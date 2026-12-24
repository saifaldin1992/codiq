/**
 * The owner's collections and malls. ق-498: a list is saved with what is in it, in one act: the
 * words and the products (or the stores) go in together or not at all.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";
import type { CollectionInput, MallInput } from "./schema.js";

const date = (value: string | null) => (value === null ? null : new Date(value));

/** What a save of either list may meet: its link taken, or the list itself gone. */
function refusal(error: unknown, taken: string, gone: HttpError): unknown {
  const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : null;
  if (code === "P2002") return new HttpError(409, "SLUG_TAKEN", taken);
  return code === "P2025" ? gone : error;
}

/** The new members in place of the old ones; none given leaves the list as it is. */
const replaced = <T>(rows: T[] | undefined) => rows && { deleteMany: {}, create: rows };

// ── collections ──────────────────────────────────────────────────────────────

const COLLECTION_SELECT = {
  id: true,
  slug: true,
  kind: true,
  title: true,
  subtitle: true,
  headlineDiscountPercent: true,
  startsAt: true,
  endsAt: true,
  sortOrder: true,
  isActive: true,
  items: {
    select: {
      productId: true,
      product: { select: { name: true, store: { select: { name: true } } } },
    },
    orderBy: { sortOrder: "asc" as const },
  },
} satisfies Prisma.MarketCollectionSelect;

function collectionView(
  row: Prisma.MarketCollectionGetPayload<{ select: typeof COLLECTION_SELECT }>
) {
  const { items, ...rest } = row;
  return {
    ...rest,
    items: items.map((item) => ({
      productId: item.productId,
      name: item.product.name,
      storeName: item.product.store.name,
    })),
  };
}

/** Bounded: the owner's collections, each up to two hundred products. */
export async function listCollections() {
  const rows = await prisma.marketCollection.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    take: 200,
    select: COLLECTION_SELECT,
  });
  return { collections: rows.map(collectionView) };
}

/** The products in the given order. Unknown or deleted ones are refused by name. */
async function itemRows(productIds: string[] | undefined) {
  if (!productIds) return undefined;
  const unique = Array.from(new Set(productIds));
  const products = await dbForPlatformDesk().product.findMany({
    where: { id: { in: unique }, deletedAt: null },
    select: { id: true, storeId: true },
  });
  const known = new Map(products.map((product) => [product.id, product.storeId]));
  const missing = unique.filter((productId) => !known.has(productId));
  if (missing.length)
    throw new HttpError(422, "PRODUCT_NOT_FOUND", "منتجات غير موجودة في السوق.", {
      productIds: missing,
    });
  return unique.map((productId, sortOrder) => ({
    productId,
    storeId: known.get(productId) as string,
    sortOrder,
  }));
}

function collectionData(input: CollectionInput) {
  return {
    slug: input.slug,
    kind: input.kind,
    title: input.title,
    subtitle: input.subtitle,
    headlineDiscountPercent: input.headlineDiscountPercent,
    startsAt: date(input.startsAt),
    endsAt: date(input.endsAt),
    sortOrder: input.sortOrder,
    isActive: input.isActive,
  };
}

const collectionGone = () => new HttpError(404, "COLLECTION_NOT_FOUND", "المجموعة غير موجودة.");
const collectionRefusal = (error: unknown) =>
  refusal(error, "هذا الرابط مستخدم لمجموعة أخرى.", collectionGone());

export async function createCollection(input: CollectionInput) {
  const items = await itemRows(input.productIds);
  const row = await prisma.marketCollection
    .create({
      data: { ...collectionData(input), items: items && { create: items } },
      select: COLLECTION_SELECT,
    })
    .catch((error) => {
      throw collectionRefusal(error);
    });
  return { collection: collectionView(row) };
}

export async function updateCollection(id: string, input: CollectionInput) {
  const items = await itemRows(input.productIds);
  const row = await prisma.marketCollection
    .update({
      where: { id },
      data: { ...collectionData(input), items: replaced(items) },
      select: COLLECTION_SELECT,
    })
    .catch((error) => {
      throw collectionRefusal(error);
    });
  return { collection: collectionView(row) };
}

export async function deleteCollection(id: string) {
  const deleted = await prisma.marketCollection.deleteMany({ where: { id } });
  if (deleted.count === 0) throw collectionGone();
  return { deleted: true };
}

// ── malls ────────────────────────────────────────────────────────────────────

const MALL_SELECT = {
  id: true,
  slug: true,
  name: true,
  description: true,
  sortOrder: true,
  isActive: true,
  stores: {
    select: { store: { select: { slug: true, name: true, marketStatus: true } } },
    orderBy: { sortOrder: "asc" as const },
  },
} satisfies Prisma.MarketMallSelect;

function mallView(row: Prisma.MarketMallGetPayload<{ select: typeof MALL_SELECT }>) {
  const { stores, ...rest } = row;
  return {
    ...rest,
    stores: stores.map((member) => ({
      slug: member.store.slug,
      name: member.store.name,
      listed: member.store.marketStatus === "listed",
    })),
  };
}

/** Bounded: the owner's malls, each up to a hundred stores. */
export async function listMalls() {
  const rows = await prisma.marketMall.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    take: 100,
    select: MALL_SELECT,
  });
  return { malls: rows.map(mallView) };
}

/** The mall's stores, by slug, in the given order. */
async function memberRows(storeSlugs: string[] | undefined) {
  if (!storeSlugs) return undefined;
  const unique = Array.from(new Set(storeSlugs));
  const stores = await prisma.store.findMany({
    where: { slug: { in: unique } },
    select: { id: true, slug: true },
  });
  const bySlug = new Map(stores.map((store) => [store.slug, store.id]));
  const missing = unique.filter((slug) => !bySlug.has(slug));
  if (missing.length)
    throw new HttpError(422, "STORE_NOT_FOUND", "متاجر غير موجودة.", { storeSlugs: missing });
  return unique.map((slug, sortOrder) => ({ storeId: bySlug.get(slug) as string, sortOrder }));
}

const mallGone = () => new HttpError(404, "MALL_NOT_FOUND", "المول غير موجود.");
const mallRefusal = (error: unknown) => refusal(error, "هذا الرابط مستخدم لمول آخر.", mallGone());

export async function createMall({ storeSlugs, ...input }: MallInput) {
  const stores = await memberRows(storeSlugs);
  const row = await prisma.marketMall
    .create({ data: { ...input, stores: stores && { create: stores } }, select: MALL_SELECT })
    .catch((error) => {
      throw mallRefusal(error);
    });
  return { mall: mallView(row) };
}

export async function updateMall(id: string, { storeSlugs, ...input }: MallInput) {
  const stores = replaced(await memberRows(storeSlugs));
  const row = await prisma.marketMall
    .update({ where: { id }, data: { ...input, stores }, select: MALL_SELECT })
    .catch((error) => {
      throw mallRefusal(error);
    });
  return { mall: mallView(row) };
}

export async function deleteMall(id: string) {
  const deleted = await prisma.marketMall.deleteMany({ where: { id } });
  if (deleted.count === 0) throw mallGone();
  return { deleted: true };
}
