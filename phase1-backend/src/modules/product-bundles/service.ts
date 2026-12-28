/**
 * Ideas study م-4 — the bundles a store sells: several products for one price, behind one link.
 *
 * A bundle is not a product and has no stock of its own: its products stay ordinary cart lines,
 * and whoever holds them whole gets the saving (`services/bundles/allocation.ts`), checked again
 * by the checkout under its lock. So a bundle is written with the price it sells for, and that
 * price must be below its products' at the time it is written — a «bundle» that saves nothing
 * is refused by name rather than shown as an offer it is not.
 */
import { optionName } from "../../../../shared/orders/option-name.js";
import { storeFeatureStopped } from "../../services/entitlement/switches.js";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { livePrices } from "../../services/live-price.js";
import { LIVE } from "../../services/soft-delete/constants.js";
import type { BundleInput } from "./schema.js";

/** A store's bundles are a short list the merchant curates. */
const BUNDLE_LIMIT = 50;

const notFound = (): never => {
  throw new HttpError(404, "RESOURCE_NOT_FOUND", "الحزمة غير موجودة في هذا المتجر.");
};

const BUNDLE_SELECT = {
  id: true,
  name: true,
  description: true,
  priceIqd: true,
  isActive: true,
  items: {
    orderBy: { position: "asc" },
    select: {
      quantity: true,
      variant: {
        select: {
          id: true,
          name: true,
          isActive: true,
          priceIqd: true,
          stockQuantity: true,
          deletedAt: true,
          product: {
            select: {
              id: true,
              name: true,
              isActive: true,
              images: { select: { id: true }, orderBy: { sortOrder: "asc" }, take: 1 },
            },
          },
        },
      },
    },
  },
} as const;

type Db = Awaited<ReturnType<typeof dbForStore>>;
type BundleRow = NonNullable<Awaited<ReturnType<typeof readBundle>>>;

function readBundle(db: Db, storeId: string, bundleId: string) {
  return db.productBundle.findFirst({ where: { id: bundleId, storeId }, select: BUNDLE_SELECT });
}

/** Each line at today's price (an hourly deal's while it runs), and what the bundle saves. */
async function priced(db: Db, row: BundleRow) {
  const live = await livePrices(
    db,
    row.items.map((item) => item.variant.id)
  );
  const items = row.items.map(({ quantity, variant }) => ({
    variantId: variant.id,
    variantName: optionName(variant, variant.product),
    productId: variant.product.id,
    productName: variant.product.name,
    imageId: variant.product.images[0]?.id ?? null,
    quantity,
    unitPriceIqd: live.get(variant.id) ?? variant.priceIqd,
    onSale: variant.isActive && variant.product.isActive && variant.deletedAt === null,
  }));
  const listTotalIqd = items.reduce((sum, item) => sum + item.unitPriceIqd * item.quantity, 0);
  const { items: _rows, ...bundle } = row;
  return { ...bundle, items, listTotalIqd, savingIqd: Math.max(0, listTotalIqd - row.priceIqd) };
}

export async function storeBundles(storeId: string) {
  const db = await dbForStore(storeId);
  const rows = await db.productBundle.findMany({
    where: { storeId },
    select: BUNDLE_SELECT,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: BUNDLE_LIMIT,
  });
  return Promise.all(rows.map((row) => priced(db, row)));
}

/** The variants named, each live in this store, with today's price. */
async function variantsFor(db: Db, storeId: string, input: BundleInput) {
  const ids = input.items.map((item) => item.variantId);
  const rows = await db.productVariant.findMany({
    where: { id: { in: ids }, storeId, isActive: true, ...LIVE, product: { isActive: true } },
    select: { id: true, priceIqd: true },
  });
  if (rows.length !== ids.length)
    throw new HttpError(
      422,
      "BUNDLE_PRODUCT_UNAVAILABLE",
      "منتج أو أكثر في الحزمة غير متاح في متجرك الآن."
    );
  const live = await livePrices(db, ids);
  const price = new Map(rows.map((row) => [row.id, live.get(row.id) ?? row.priceIqd]));
  const listTotal = input.items.reduce(
    (sum, item) => sum + price.get(item.variantId)! * item.quantity,
    0
  );
  if (input.priceIqd >= listTotal)
    throw new HttpError(
      422,
      "BUNDLE_PRICE_NOT_LOWER",
      `سعر الحزمة يجب أن يكون أقلّ من مجموع أسعار منتجاتها (${listTotal} د.ع).`,
      { listTotalIqd: listTotal }
    );
}

function itemRows(storeId: string, input: BundleInput) {
  return input.items.map((item, position) => ({ storeId, position, ...item }));
}

export async function createBundle(storeId: string, input: BundleInput) {
  const db = await dbForStoreWrite(storeId);
  if ((await db.productBundle.count({ where: { storeId } })) >= BUNDLE_LIMIT)
    throw new HttpError(409, "BUNDLE_LIMIT", `لمتجرك ${BUNDLE_LIMIT} حزمة، وهو الحدّ.`);
  await variantsFor(db, storeId, input);
  const { items: _items, ...fields } = input;
  const created = await db.$transaction(async (tx) => {
    const row = await tx.productBundle.create({
      data: { storeId, ...fields },
      select: { id: true },
    });
    await tx.productBundleItem.createMany({
      data: itemRows(storeId, input).map((item) => ({ ...item, bundleId: row.id })),
    });
    return row;
  });
  return priced(db, (await readBundle(db, storeId, created.id))!);
}

/** The whole bundle is rewritten: its fields, and its lines replaced in one transaction. */
export async function updateBundle(storeId: string, bundleId: string, input: BundleInput) {
  const db = await dbForStoreWrite(storeId);
  await variantsFor(db, storeId, input);
  const { items: _items, ...fields } = input;
  await db.$transaction(async (tx) => {
    const { count } = await tx.productBundle.updateMany({
      where: { id: bundleId, storeId },
      data: fields,
    });
    if (!count) notFound();
    await tx.productBundleItem.deleteMany({ where: { bundleId, storeId } });
    await tx.productBundleItem.createMany({
      data: itemRows(storeId, input).map((row) => ({ ...row, bundleId })),
    });
  });
  return priced(db, (await readBundle(db, storeId, bundleId))!);
}

export async function removeBundle(storeId: string, bundleId: string) {
  const db = await dbForStoreWrite(storeId);
  const { count } = await db.productBundle.deleteMany({ where: { id: bundleId, storeId } });
  if (!count) notFound();
}

/** The shopper's page: an active bundle whose every product is on sale, each line's stock. */
export async function storefrontBundle(storeId: string, bundleId: string) {
  const db = await dbForStore(storeId);
  const row = await readBundle(db, storeId, bundleId);
  if (!row || !row.isActive) return notFound();
  if (await storeFeatureStopped(storeId, "bundles")) return notFound();
  const bundle = await priced(db, row);
  if (bundle.items.some((item) => !item.onSale) || bundle.savingIqd <= 0) return notFound();
  const reserved = await db.inventoryReservation.groupBy({
    by: ["variantId"],
    where: {
      storeId,
      variantId: { in: bundle.items.map((item) => item.variantId) },
      status: "active",
    },
    _sum: { quantity: true },
  });
  const held = new Map(reserved.map((entry) => [entry.variantId, entry._sum.quantity ?? 0]));
  const stock = new Map(row.items.map((item) => [item.variant.id, item.variant.stockQuantity]));
  const { isActive: _active, ...shown } = bundle;
  return {
    ...shown,
    items: bundle.items.map(({ onSale: _onSale, ...item }) => ({
      ...item,
      // enough for one whole bundle: its quantity, not just one unit
      isAvailable:
        (stock.get(item.variantId) ?? 0) - (held.get(item.variantId) ?? 0) >= item.quantity,
    })),
  };
}
