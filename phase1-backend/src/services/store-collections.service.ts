/**
 * Phase 33 (ق-271, ق-279) — the store's hand-picked collections.
 *
 * A collection is a title and an ordered list of the store's own products. The database refuses
 * an item that pairs two stores (both foreign keys go through `(id, store_id)`); this service
 * additionally checks every product is live in THIS store before it writes, so the merchant gets
 * a named error rather than a constraint violation.
 *
 * The public side never lists products itself: it hands the ordered ids to the catalog, which
 * re-reads them through the one projection every card uses and drops what is hidden or deleted.
 */
import { HttpError } from "../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../db/tenant-router.js";
import { LIVE } from "./soft-delete/constants.js";
import { UUID_PATTERN } from "./keyset-cursor.js";

/** A front page with twenty rails is a catalogue, not a front page. */
const MAX_COLLECTIONS_PER_STORE = 20;
/** A rail shows a handful; four dozen leaves room for the «عرض الكل» page. */
export const MAX_PRODUCTS_PER_COLLECTION = 48;

const notFound = () => new HttpError(404, "COLLECTION_NOT_FOUND", "المجموعة غير موجودة.");

const COLLECTION_SELECT = {
  id: true,
  title: true,
  position: true,
  isActive: true,
  showInMenu: true,
  items: {
    orderBy: { position: "asc" },
    select: { productId: true, product: { select: { name: true, isActive: true } } },
  },
} as const;

type CollectionRow = {
  id: string;
  title: string;
  position: number;
  isActive: boolean;
  showInMenu: boolean;
  items: { productId: string; product: { name: string; isActive: boolean } }[];
};

const view = (row: CollectionRow) => ({
  id: row.id,
  title: row.title,
  position: row.position,
  isActive: row.isActive,
  showInMenu: row.showInMenu,
  products: row.items.map((item) => ({
    id: item.productId,
    name: item.product.name,
    isActive: item.product.isActive,
  })),
});

export async function listStoreCollections(storeId: string) {
  const rows = await (
    await dbForStore(storeId)
  ).storeCollection.findMany({
    where: { storeId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: COLLECTION_SELECT,
  });
  return { collections: rows.map(view) };
}

export async function createStoreCollection(storeId: string, input: { title: string }) {
  const db = await dbForStoreWrite(storeId);
  return db.$transaction(async (tx) => {
    // The store row is the lock: two tabs creating at once cannot both slip under the cap.
    await tx.$queryRaw`SELECT id FROM stores WHERE id = ${storeId}::uuid FOR UPDATE`;
    const existing = await tx.storeCollection.aggregate({
      where: { storeId },
      _count: { _all: true },
      _max: { position: true },
    });
    if (existing._count._all >= MAX_COLLECTIONS_PER_STORE) {
      throw new HttpError(
        409,
        "COLLECTION_LIMIT_REACHED",
        `لمتجرك ${MAX_COLLECTIONS_PER_STORE} مجموعة، وهو الحدّ. احذف مجموعةً لا تحتاجها أوّلاً.`
      );
    }
    const row = await tx.storeCollection.create({
      data: { storeId, title: input.title, position: (existing._max.position ?? -1) + 1 },
      select: COLLECTION_SELECT,
    });
    return view(row);
  });
}

export async function updateStoreCollection(
  storeId: string,
  collectionId: string,
  input: { title?: string; isActive?: boolean; showInMenu?: boolean; position?: number }
) {
  if (!UUID_PATTERN.test(collectionId)) throw notFound();
  const db = await dbForStoreWrite(storeId);
  const updated = await db.storeCollection.updateMany({
    where: { id: collectionId, storeId },
    data: input,
  });
  if (updated.count !== 1) throw notFound();
  const row = await db.storeCollection.findFirstOrThrow({
    where: { id: collectionId, storeId },
    select: COLLECTION_SELECT,
  });
  return view(row);
}

export async function deleteStoreCollection(storeId: string, collectionId: string) {
  if (!UUID_PATTERN.test(collectionId)) throw notFound();
  const removed = await (
    await dbForStoreWrite(storeId)
  ).storeCollection.deleteMany({ where: { id: collectionId, storeId } });
  if (removed.count !== 1) throw notFound();
}

/** Replaces the collection's products with `productIds`, in that order. */
export async function setCollectionProducts(
  storeId: string,
  collectionId: string,
  productIds: string[]
) {
  if (!UUID_PATTERN.test(collectionId)) throw notFound();
  const db = await dbForStoreWrite(storeId);
  return db.$transaction(async (tx) => {
    const collection = await tx.storeCollection.findFirst({
      where: { id: collectionId, storeId },
      select: { id: true },
    });
    if (!collection) throw notFound();
    const owned = await tx.product.count({
      where: { storeId, id: { in: productIds }, ...LIVE },
    });
    if (owned !== productIds.length) {
      throw new HttpError(
        422,
        "COLLECTION_PRODUCT_NOT_FOUND",
        "أحد المنتجات المختارة ليس من منتجات متجرك أو حُذف. حدّث الصفحة واختر من جديد."
      );
    }
    await tx.storeCollectionProduct.deleteMany({ where: { collectionId, storeId } });
    await tx.storeCollectionProduct.createMany({
      data: productIds.map((productId, position) => ({
        collectionId,
        storeId,
        productId,
        position,
      })),
    });
    const row = await tx.storeCollection.findFirstOrThrow({
      where: { id: collectionId, storeId },
      select: COLLECTION_SELECT,
    });
    return view(row);
  });
}

/** The shopper's list: active collections with at least one product he may see. */
export async function publicCollections(storeId: string) {
  const rows = await (
    await dbForStore(storeId)
  ).storeCollection.findMany({
    where: {
      storeId,
      isActive: true,
      items: { some: { product: { isActive: true, ...LIVE } } },
    },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, title: true, showInMenu: true }, // م-7: a menu link to its own page
  });
  return { collections: rows };
}

/**
 * The ordered product ids of an ACTIVE collection of this store — the catalog filters them to
 * what may be shown. An unknown, foreign or switched-off collection is a 404, never an empty
 * list, so a stale link says what happened.
 */
export async function collectionProductIds(storeId: string, collectionId: string) {
  if (!UUID_PATTERN.test(collectionId)) throw notFound();
  const row = await (
    await dbForStore(storeId)
  ).storeCollection.findFirst({
    where: { id: collectionId, storeId, isActive: true },
    select: { items: { orderBy: { position: "asc" }, select: { productId: true } } },
  });
  if (!row) throw notFound();
  return row.items.map((item) => item.productId);
}
