/**
 * Ideas study ك-3 — the brands the platform keeps. The owner adds them with a logo; a store links
 * its own brand to one (the link lives on store_brands); the market shows a brand's page with the
 * products of every listed store that linked it. Deleting a platform brand unlinks the stores'
 * brands (ON DELETE SET NULL) and leaves their products where they were.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { dbForStoreWrite } from "../../db/tenant-router.js";
import { deleteMarketImageObjects, putMarketImage } from "../../services/storage/store-images.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "../../services/list-page.js";
import { containsWords } from "../../services/search/contains.js";
import type { PlatformBrandInput } from "./schema.js";

const notFound = (): never => {
  throw new HttpError(404, "PLATFORM_BRAND_NOT_FOUND", "العلامة غير موجودة.");
};

function taken(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
    throw new HttpError(409, "PLATFORM_BRAND_TAKEN", "توجد علامة بهذا الاسم أو العنوان.");
  throw error;
}

type LogoFields = { slug: string; logoObjectKey: string | null };

/** The logo's address changes with every upload (the key carries a fresh uuid), so it caches. */
function brandLogoUrl({ slug, logoObjectKey }: LogoFields) {
  if (!logoObjectKey) return null;
  const version = logoObjectKey.split("/").pop()?.split(".")[0] ?? "";
  return `/api/market/brands/${encodeURIComponent(slug)}/logo?v=${version}`;
}

const VIEW = { id: true, slug: true, name: true, logoObjectKey: true } as const;
type ViewRow = { id: string; slug: string; name: string; logoObjectKey: string | null };
export const brandView = ({ logoObjectKey, ...brand }: ViewRow) => ({
  ...brand,
  logoUrl: brandLogoUrl({ slug: brand.slug, logoObjectKey }),
});

/** The owner's list, newest first, each with how many store brands are linked to it. */
export async function listPlatformBrands(query: { cursor?: string; limit?: unknown }) {
  const limit = parseListLimit(query.limit);
  const cursor = await readListCursor("platform_brands", query.cursor);
  const rows = await prisma.platformBrand.findMany({
    where: keysetWhere("createdAt", "desc", cursor),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: { ...VIEW, createdAt: true, _count: { select: { storeBrands: true } } },
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor("platform_brands", last.createdAt, last.id)
  );
  return {
    brands: page.map(({ _count, createdAt: _, ...row }) => ({
      ...brandView(row),
      linkedStores: _count.storeBrands,
    })),
    nextCursor,
  };
}

export async function createPlatformBrand(input: PlatformBrandInput) {
  const row = await prisma.platformBrand.create({ data: input, select: VIEW }).catch(taken);
  return { brand: brandView(row) };
}

export async function updatePlatformBrand(id: string, input: PlatformBrandInput) {
  const { count } = await prisma.platformBrand
    .updateMany({ where: { id }, data: input })
    .catch(taken);
  if (!count) notFound();
  return {
    brand: brandView(await prisma.platformBrand.findUniqueOrThrow({ where: { id }, select: VIEW })),
  };
}

export async function deletePlatformBrand(id: string) {
  const row = await prisma.platformBrand.findUnique({ where: { id }, select: VIEW });
  if (!row) return notFound();
  await prisma.platformBrand.delete({ where: { id } });
  if (row.logoObjectKey) await deleteMarketImageObjects([row.logoObjectKey]);
}

export async function setPlatformBrandLogo(id: string, file: Express.Multer.File | undefined) {
  if (!file) throw new HttpError(422, "IMAGE_REQUIRED", "اختر صورة الشعار.");
  const row = await prisma.platformBrand.findUnique({ where: { id }, select: VIEW });
  if (!row) return notFound();
  const stored = await putMarketImage("brands", file);
  try {
    await prisma.platformBrand.update({
      where: { id },
      data: { logoObjectKey: stored.objectKey, logoContentType: stored.contentType },
    });
  } catch (error) {
    await deleteMarketImageObjects([stored.objectKey]);
    throw error;
  }
  if (row.logoObjectKey) await deleteMarketImageObjects([row.logoObjectKey]);
  return { brand: brandView({ ...row, logoObjectKey: stored.objectKey }) };
}

/** The merchant's search when linking: names containing the letters (ق-455), at most ten. */
export async function searchPlatformBrands(q: string) {
  const named = q ? containsWords(Prisma.sql`name`, q) : Prisma.sql`true`;
  const rows = await prisma.$queryRaw<ViewRow[]>`
    SELECT id, slug, name, logo_object_key AS "logoObjectKey" FROM platform_brands
     WHERE ${named} ORDER BY name, id LIMIT 10`;
  return rows.map(brandView);
}

/**
 * The platform brand named like each of these store brands, whatever the case or the spaces
 * around it — the same rule both tables' unique indexes keep. Keyed by the lowered name.
 */
export async function brandsNamedLike(names: string[]) {
  if (!names.length) return new Map<string, ReturnType<typeof brandView>>();
  const keys = Array.from(new Set(names.map((name) => name.trim().toLowerCase())));
  const rows = await prisma.$queryRaw<ViewRow[]>`
    SELECT id, slug, name, logo_object_key AS "logoObjectKey" FROM platform_brands
     WHERE lower(btrim(name)) = ANY(${keys}::text[])`;
  return new Map(rows.map((row) => [row.name.trim().toLowerCase(), brandView(row)]));
}

/** A store links ITS brand to a platform brand, or `null` unlinks it. */
export async function linkStoreBrand(
  storeId: string,
  brandId: string,
  platformBrandId: string | null
) {
  if (platformBrandId && !(await prisma.platformBrand.count({ where: { id: platformBrandId } })))
    throw new HttpError(422, "INVALID_INPUT", "العلامة غير موجودة في قائمة المنصّة.");
  const db = await dbForStoreWrite(storeId);
  const { count } = await db.storeBrand.updateMany({
    where: { id: brandId, storeId },
    data: { platformBrandId },
  });
  if (!count) throw new HttpError(404, "RESOURCE_NOT_FOUND", "العلامة غير موجودة في هذا المتجر.");
  return { id: brandId, platformBrandId };
}

/** The brand's page in the market: its name, logo, and how many listed stores carry it. */
export async function marketBrand(slug: string) {
  const row = await prisma.platformBrand.findUnique({ where: { slug }, select: VIEW });
  if (!row) return notFound();
  const stores = await prisma.store.count({
    where: {
      marketStatus: "listed",
      isActive: true,
      brands: { some: { platformBrandId: row.id } },
    },
  });
  return { brand: { ...brandView(row), storeCount: stores } };
}

export async function brandLogo(slug: string) {
  const row = await prisma.platformBrand.findUnique({
    where: { slug },
    select: { logoObjectKey: true, logoContentType: true },
  });
  if (!row?.logoObjectKey || !row.logoContentType) return notFound();
  return { objectKey: row.logoObjectKey, contentType: row.logoContentType };
}
