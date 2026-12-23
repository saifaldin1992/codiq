/**
 * ق-426 — the codes of a «codes» product.
 *
 *   sealed   a code is money: the database keeps it encrypted, and knows a repeated one by its
 *            fingerprint. Only the merchant's product page and the buyer's order open it.
 *   stock    the product's stock IS its codes. `syncCodeStock` counts them and writes the number;
 *            nothing else writes it — not a typed quantity, not a completion, not a return.
 *   switch   selling codes is opened by the owner (`digital.codes_enabled`), closed until then.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { openSecret, sealSecret, secretFingerprints } from "../auth/secret-box.js";
import { enqueueLowStockIfCrossed } from "../notifications/notification-outbox.service.js";
import { resolveSetting } from "./config.service.js";
import { LIVE } from "./soft-delete/constants.js";

type Tx = Prisma.TransactionClient;

const PURPOSE = "digital-code";
export const sealCode = (code: string) => sealSecret(PURPOSE, code);
export const openCode = (stored: string) => openSecret(PURPOSE, stored);
/** The product is part of it: the same code on two products leaves no trace that it is the same. */
export const codeFingerprints = (productId: string, code: string) =>
  secretFingerprints(PURPOSE, `${productId}:${code}`);

/** What the till may sell: a code is shown on the buyer's order page, and a till sale has none. */
export const AT_TILL = {
  ...LIVE,
  OR: [{ digitalKind: null }, { digitalKind: "content" }],
} satisfies Prisma.ProductWhereInput;

export function refuseOptionOnDigital(product: { digitalKind: string | null }) {
  if (product.digitalKind)
    throw new HttpError(
      422,
      "DIGITAL_PRODUCT_HAS_OPTIONS",
      "المنتج الرقميّ بخيار واحد؛ احذف الخيارات الأخرى أولاً."
    );
}

export async function codesOpen(client: Tx): Promise<boolean> {
  return (await resolveSetting("digital.codes_enabled", {}, client)).value === true;
}

export async function refuseWhileCodesClosed(client: Tx) {
  if (!(await codesOpen(client)))
    throw new HttpError(409, "DIGITAL_CODES_CLOSED", "بيع الرموز الرقميّة غير متاح حالياً.");
}

/** The product's one option, locked: hand-overs, uploads and removals of its codes wait here. */
export async function lockCodeStock(tx: Tx, storeId: string, productId: string) {
  const [variant] = await tx.$queryRaw<{ id: string; stock_quantity: number }[]>`
    SELECT id, stock_quantity FROM product_variants
     WHERE store_id = ${storeId}::uuid AND product_id = ${productId}::uuid
     ORDER BY is_default DESC, position, id LIMIT 1 FOR UPDATE`;
  return variant ?? null;
}

/** A codes product now: codes nobody has, and what its open orders reserve and have received. */
async function codeCounts(tx: Tx, storeId: string, productId: string) {
  const [now] = await tx.$queryRaw<{ codes: number; handed: number; reserved: number }[]>`
    SELECT (SELECT count(*) FROM digital_codes
             WHERE product_id = ${productId}::uuid AND status = 'available')::int AS codes,
           COALESCE(sum(LEAST(r.quantity, h.handed)), 0)::int AS handed,
           COALESCE(sum(r.quantity), 0)::int AS reserved
      FROM inventory_reservations r
     CROSS JOIN LATERAL (SELECT count(*) AS handed FROM digital_codes c
                          WHERE c.product_id = r.product_id AND c.order_id = r.order_id) h
     WHERE r.store_id = ${storeId}::uuid AND r.product_id = ${productId}::uuid
       AND r.status = 'active'`;
  // A code handed to an open order is inside that order's own reservation until it completes.
  const stock = now.codes + now.handed;
  return { stock, free: stock - now.reserved };
}

/**
 * Takes up to `wanted` codes for the order, oldest first. An order whose reservation has lapsed
 * takes only what no other order is waiting for.
 */
export async function takeCodes(
  tx: Tx,
  order: { storeId: string; orderId: string },
  productId: string,
  wanted: number
) {
  const { storeId, orderId } = order;
  await lockCodeStock(tx, storeId, productId);
  const holds = await tx.inventoryReservation.count({
    where: { storeId, orderId, productId, status: "active" },
  });
  const free = holds ? wanted : (await codeCounts(tx, storeId, productId)).free;
  const rows = await tx.digitalCode.findMany({
    where: { storeId, productId, status: "available" },
    select: { id: true, code: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: Math.max(0, Math.min(wanted, free)),
  });
  await tx.digitalCode.updateMany({
    where: { id: { in: rows.map((row) => row.id) } },
    data: { status: "delivered", orderId, deliveredAt: new Date() },
  });
  await syncCodeStock(tx, storeId, productId, "digital_codes_handed");
  return rows.map((row) => ({ id: row.id, payload: sealCode(openCode(row.code)) }));
}

/** Writes the stock its codes say; `free` is what is left after every order that waits. */
export async function syncCodeStock(tx: Tx, storeId: string, productId: string, reason: string) {
  const variant = await lockCodeStock(tx, storeId, productId);
  if (!variant) return { free: 0 };
  const { stock, free } = await codeCounts(tx, storeId, productId);
  const delta = stock - variant.stock_quantity;
  if (delta === 0) return { free };
  const row = await tx.productVariant.update({
    where: { id: variant.id },
    data: { stockQuantity: stock },
    select: { name: true, sku: true, lowStockThreshold: true, product: { select: { name: true } } },
  });
  await tx.inventoryMovement.create({
    data: { storeId, productId, variantId: variant.id, delta, reason },
  });
  if (delta < 0)
    await enqueueLowStockIfCrossed(tx, {
      storeId,
      productId,
      variantId: variant.id,
      productName: row.product.name,
      variantName: row.name,
      sku: row.sku,
      previousQuantity: variant.stock_quantity,
      stockQuantity: stock,
      lowStockThreshold: row.lowStockThreshold,
    });
  return { free };
}
