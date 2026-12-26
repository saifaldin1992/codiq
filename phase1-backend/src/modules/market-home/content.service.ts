/**
 * The owner's side: banners, the front page's blocks and the market category
 * tree (collections and malls: lists.service.ts). Everything here is platform content — no tenant
 * column to scope by — so every write is gated by `brand.manage` at the route.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../auth/auth.errors.js";
import {
  deleteMarketImageObjects,
  putMarketImage,
} from "../../services/product-image-storage.service.js";
import { forgetMarketCategories } from "../market-catalog/categories.service.js";
import { withLinkNames } from "./arrange.service.js";
import { bannerImageUrl } from "./home.service.js";
import type { BannerInput, HomeSectionsInput } from "./schema.js";

const date = (value: string | null) => (value === null ? null : new Date(value));

function uniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

// ── banners ──────────────────────────────────────────────────────────────────

const BANNER_SELECT = {
  id: true,
  placement: true,
  title: true,
  subtitle: true,
  imageObjectKey: true,
  linkKind: true,
  linkTarget: true,
  startsAt: true,
  endsAt: true,
  sortOrder: true,
  isActive: true,
  isAd: true,
  views: true,
  clicks: true,
  createdAt: true,
} satisfies Prisma.MarketBannerSelect;

function bannerView(row: Prisma.MarketBannerGetPayload<{ select: typeof BANNER_SELECT }>) {
  const { imageObjectKey, ...rest } = row;
  return { ...rest, imageUrl: bannerImageUrl(row.id, imageObjectKey) };
}

/** Bounded: the owner's whole banner board (a few dozen across four placements). */
export async function listBanners() {
  const rows = await prisma.marketBanner.findMany({
    orderBy: [{ placement: "asc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
    take: 200,
    select: BANNER_SELECT,
  });
  return { banners: await withLinkNames(rows.map(bannerView)) };
}

function bannerData(input: BannerInput) {
  return {
    placement: input.placement,
    title: input.title,
    subtitle: input.subtitle,
    linkKind: input.linkKind,
    linkTarget: input.linkTarget,
    startsAt: date(input.startsAt),
    endsAt: date(input.endsAt),
    sortOrder: input.sortOrder,
    isActive: input.isActive,
    isAd: input.isAd,
  };
}

export async function createBanner(input: BannerInput) {
  return {
    banner: bannerView(
      await prisma.marketBanner.create({ data: bannerData(input), select: BANNER_SELECT })
    ),
  };
}

export async function updateBanner(id: string, input: BannerInput) {
  const moved = await prisma.marketBanner.updateMany({ where: { id }, data: bannerData(input) });
  if (moved.count === 0) throw new HttpError(404, "BANNER_NOT_FOUND", "البنر غير موجود.");
  return {
    banner: bannerView(
      await prisma.marketBanner.findUniqueOrThrow({ where: { id }, select: BANNER_SELECT })
    ),
  };
}

export async function deleteBanner(id: string) {
  const row = await prisma.marketBanner.findUnique({
    where: { id },
    select: { imageObjectKey: true },
  });
  if (!row) throw new HttpError(404, "BANNER_NOT_FOUND", "البنر غير موجود.");
  await prisma.marketBanner.delete({ where: { id } });
  if (row.imageObjectKey) await deleteMarketImageObjects([row.imageObjectKey]);
  return { deleted: true };
}

export async function setBannerImage(id: string, file: Express.Multer.File | undefined) {
  if (!file) throw new HttpError(422, "INVALID_BANNER_IMAGE", "صورة البنر مطلوبة.");
  const row = await prisma.marketBanner.findUnique({
    where: { id },
    select: { imageObjectKey: true },
  });
  if (!row) throw new HttpError(404, "BANNER_NOT_FOUND", "البنر غير موجود.");
  const stored = await putMarketImage("banners", file);
  try {
    await prisma.marketBanner.update({
      where: { id },
      data: {
        imageObjectKey: stored.objectKey,
        imageContentType: stored.contentType,
        imageByteSize: stored.byteSize,
      },
    });
  } catch (error) {
    await deleteMarketImageObjects([stored.objectKey]);
    throw error;
  }
  if (row.imageObjectKey) await deleteMarketImageObjects([row.imageObjectKey]);
  return {
    banner: bannerView(
      await prisma.marketBanner.findUniqueOrThrow({ where: { id }, select: BANNER_SELECT })
    ),
  };
}

// ── the front page ───────────────────────────────────────────────────────────

/** Bounded: at most forty blocks. Inactive ones included — the owner switches them back on from here. */
export async function listHomeSections() {
  return {
    sections: await prisma.marketHomeSection.findMany({ orderBy: { position: "asc" }, take: 40 }),
  };
}

/** Replaces the whole page at once: the order the owner sees is the order shoppers get. */
export async function replaceHomeSections(input: HomeSectionsInput) {
  await prisma.$transaction([
    prisma.marketHomeSection.deleteMany({}),
    prisma.marketHomeSection.createMany({
      data: input.sections.map((section, index) => ({
        kind: section.kind,
        title: section.title,
        config: section.config,
        isActive: section.isActive,
        position: index + 1,
      })),
    }),
  ]);
  return listHomeSections();
}

// ── the category tree ────────────────────────────────────────────────────────

async function assertParent(parentId: number | null, selfId: number | null) {
  if (parentId === null) return;
  if (parentId === selfId)
    throw new HttpError(422, "INVALID_CATEGORY_PARENT", "لا تكون الفئة أمّاً لنفسها.");
  const parent = await prisma.marketCategory.findUnique({
    where: { id: parentId },
    select: { parentId: true },
  });
  if (!parent) throw new HttpError(422, "INVALID_CATEGORY_PARENT", "الفئة الأمّ غير موجودة.");
  if (parent.parentId !== null)
    throw new HttpError(
      422,
      "CATEGORY_DEPTH_EXCEEDED",
      "فئات السوق مستويان فقط: اختر فئة رئيسيّة."
    );
  if (selfId !== null && (await prisma.marketCategory.count({ where: { parentId: selfId } })) > 0) {
    throw new HttpError(
      422,
      "CATEGORY_DEPTH_EXCEEDED",
      "لهذه الفئة فئات فرعيّة، فلا تصير فرعيّة بنفسها."
    );
  }
}

/** Bounded: the whole tree, inactive categories included (about fifty rows). */
export async function listCategoriesForOwner() {
  return {
    categories: await prisma.marketCategory.findMany({
      orderBy: [{ parentId: { sort: "asc", nulls: "first" } }, { sortOrder: "asc" }, { id: "asc" }],
      select: {
        id: true,
        slug: true,
        nameAr: true,
        parentId: true,
        sortOrder: true,
        isActive: true,
      },
    }),
  };
}

export async function createCategory(input: {
  slug: string;
  name: string;
  parentId: number | null;
  sortOrder: number;
}) {
  await assertParent(input.parentId, null);
  try {
    const row = await prisma.marketCategory.create({
      data: {
        slug: input.slug,
        nameAr: input.name,
        parentId: input.parentId,
        sortOrder: input.sortOrder,
      },
      select: { id: true },
    });
    forgetMarketCategories();
    return { categoryId: row.id };
  } catch (error) {
    if (uniqueViolation(error))
      throw new HttpError(409, "SLUG_TAKEN", "هذا الرابط مستخدم لفئة أخرى.");
    throw error;
  }
}

export async function updateCategory(
  id: number,
  input: { name: string; parentId: number | null; sortOrder: number; isActive: boolean }
) {
  await assertParent(input.parentId, id);
  const moved = await prisma.marketCategory.updateMany({
    where: { id },
    data: {
      nameAr: input.name,
      parentId: input.parentId,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    },
  });
  if (moved.count === 0) throw new HttpError(404, "CATEGORY_NOT_FOUND", "الفئة غير موجودة.");
  forgetMarketCategories();
  return { categoryId: id };
}
