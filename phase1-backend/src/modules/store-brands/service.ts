/**
 * Ideas study ك-3 — the brands a store keeps and puts its products under. A name is unique in
 * the store whatever its case or spaces (store_brands_store_name_uq) and a store keeps at most a
 * hundred; a product is under one brand of ITS store (products_brand_fk is composite), and the
 * storefront shows only brands with something on sale.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { STORE_BRANDS_MAX } from "../../http/schemas/store-brands.schema.js";
import { LIVE } from "../../services/soft-delete/constants.js";
import { agenciesInForce, badgeOf, lastPapers } from "../../services/agency-badge.js";
import { brandsNamedLike, brandView } from "../platform-brands/service.js";
import { removeDocument } from "../store-identity/document.js";

const brandNotFound = (): never => {
  throw new HttpError(404, "RESOURCE_NOT_FOUND", "العلامة غير موجودة في هذا المتجر.");
};

function nameTaken(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
    throw new HttpError(409, "STORE_BRAND_NAME_TAKEN", "توجد علامة بهذا الاسم في متجرك.");
  throw error;
}

const ON_SALE = { isActive: true, ...LIVE } as const;

/**
 * Every brand of the store, each with how many of its products are not in the trash, the
 * platform's brand it is linked to, and — while it is not linked — the platform's brand of the
 * same name to suggest (ك-3).
 */
export async function storeBrands(storeId: string) {
  const db = await dbForStore(storeId);
  const brands = await db.storeBrand.findMany({
    where: { storeId },
    select: {
      id: true,
      name: true,
      platformBrand: { select: { id: true, slug: true, name: true, logoObjectKey: true } },
      agencies: agenciesInForce(),
      _count: { select: { products: { where: LIVE } } },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: STORE_BRANDS_MAX,
  });
  const named = await brandsNamedLike(
    brands.filter((brand) => !brand.platformBrand).map((brand) => brand.name)
  );
  const papers = await lastPapers(db, storeId);
  return brands.map(({ _count, platformBrand, agencies, ...brand }) => ({
    ...brand,
    productCount: _count.products,
    agency: {
      badge: badgeOf({ name: brand.name, agencies }),
      lastPaper: papers.get(brand.id) ?? null,
    },
    platformBrand: platformBrand ? brandView(platformBrand) : null,
    suggestion: platformBrand ? null : (named.get(brand.name.trim().toLowerCase()) ?? null),
  }));
}

/** The storefront's brands: only those with a product on sale, counted by those products. */
export async function storefrontBrands(storeId: string) {
  const db = await dbForStore(storeId);
  const brands = await db.storeBrand.findMany({
    where: { storeId, products: { some: ON_SALE } },
    select: {
      id: true,
      name: true,
      agencies: agenciesInForce(),
      _count: { select: { products: { where: ON_SALE } } },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: STORE_BRANDS_MAX,
  });
  return brands.map(({ _count, agencies, ...brand }) => ({
    ...brand,
    productCount: _count.products,
    agency: badgeOf({ name: brand.name, agencies }),
  }));
}

export async function addStoreBrand(storeId: string, name: string) {
  const db = await dbForStoreWrite(storeId);
  if ((await db.storeBrand.count({ where: { storeId } })) >= STORE_BRANDS_MAX)
    throw new HttpError(
      409,
      "STORE_BRAND_LIMIT",
      `لمتجرك ${STORE_BRANDS_MAX} علامة، وهو الحدّ. احذف علامة لا تستعملها أوّلاً.`
    );
  const brand = await db.storeBrand
    .create({ data: { storeId, name }, select: { id: true, name: true } })
    .catch(nameTaken);
  return { ...brand, productCount: 0 };
}

export async function renameStoreBrand(storeId: string, brandId: string, name: string) {
  const db = await dbForStoreWrite(storeId);
  const { count } = await db.storeBrand
    .updateMany({ where: { id: brandId, storeId }, data: { name } })
    .catch(nameTaken);
  return count ? { id: brandId, name } : brandNotFound();
}

/**
 * The products stay — trashed ones too — without a brand; then the brand goes, and with it a
 * paper of its agency that was waiting for an answer.
 */
export async function removeStoreBrand(storeId: string, brandId: string) {
  const db = await dbForStoreWrite(storeId);
  const waiting = await db.brandAgency.findMany({
    where: { storeId, brandId, status: "pending" },
    select: { objectKey: true },
  });
  await db.$transaction(async (tx) => {
    await tx.product.updateMany({ where: { storeId, brandId }, data: { brandId: null } });
    const { count } = await tx.storeBrand.deleteMany({ where: { id: brandId, storeId } });
    if (!count) brandNotFound();
  });
  for (const { objectKey } of waiting) await removeDocument(objectKey);
}

/** A live product of the store under one of the store's brands, or `null` for none. */
export async function setProductBrand(storeId: string, productId: string, brandId: string | null) {
  const db = await dbForStoreWrite(storeId);
  if (brandId && !(await db.storeBrand.count({ where: { id: brandId, storeId } })))
    throw new HttpError(422, "INVALID_INPUT", "العلامة غير موجودة في هذا المتجر.");
  const { count } = await db.product.updateMany({
    where: { id: productId, storeId, ...LIVE },
    data: { brandId },
  });
  if (!count) throw new HttpError(404, "RESOURCE_NOT_FOUND", "المنتج غير موجود في هذا المتجر.");
  const brand = brandId
    ? await db.storeBrand.findFirst({
        where: { id: brandId, storeId },
        select: { id: true, name: true },
      })
    : null;
  return { id: productId, brand };
}
