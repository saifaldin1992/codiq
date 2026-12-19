/**
 * Digital products, the hand-over. Owed per order line: one code per unit for a «codes» product,
 * the content once for a «content» product. `deliverOwed` hands over whatever is still owed and
 * nothing twice, so every moment that means «paid» may call it:
 *
 *   · a card payment confirmed (market-payments);
 *   · the order completed — the courier collected the cash (the order state machine);
 *   · the merchant confirming he received the money (the deliver route).
 *
 * Codes are taken oldest first, under `FOR UPDATE SKIP LOCKED`, so two hand-overs at once never
 * give one code twice. A line short of codes is handed what there is; the rest follows the next
 * time it is called, after the merchant uploads more.
 *
 * The buyer is told by mail with a LINK to his order, never the codes: a code is money, and the
 * outbox row and the mail provider's logs would otherwise hold it for as long as they keep mail.
 */
import { Prisma } from "@prisma/client";
import { signalOutboxWork } from "../jobs/outbox-signal.js";

type Tx = Prisma.TransactionClient;

/** Moves a digital product's ONE option's stock — its codes — with a movement row. */
export async function moveStock(
  tx: Tx,
  storeId: string,
  product: { id: string; variants: { id: string; isDefault: boolean }[] },
  delta: number,
  reason: string
) {
  const variant = product.variants.find((row) => row.isDefault) ?? product.variants[0];
  if (!variant || delta === 0) return;
  const moved = await tx.productVariant.updateMany({
    where: { id: variant.id, storeId, ...(delta < 0 ? { stockQuantity: { gte: -delta } } : {}) },
    data: { stockQuantity: { increment: delta } },
  });
  if (moved.count === 1)
    await tx.inventoryMovement.create({
      data: { storeId, productId: product.id, variantId: variant.id, delta, reason },
    });
}

async function owedLines(tx: Tx, storeId: string, orderId: string) {
  const items = await tx.orderItem.findMany({
    where: { orderId, order: { storeId }, productId: { not: null } },
    select: {
      id: true,
      productId: true,
      productName: true,
      quantity: true,
      _count: { select: { digitalDeliveries: true } },
    },
  });
  const products = await tx.product.findMany({
    where: {
      storeId,
      id: { in: items.map((item) => item.productId as string) },
      digitalKind: { not: null },
    },
    select: { id: true, digitalKind: true, digitalContent: true },
  });
  const byId = new Map(products.map((product) => [product.id, product]));
  return items.flatMap((item) => {
    const product = byId.get(item.productId as string);
    if (!product) return [];
    const due = product.digitalKind === "codes" ? item.quantity : 1;
    const owed = due - item._count.digitalDeliveries;
    return owed > 0 ? [{ item, product, owed }] : [];
  });
}

/**
 * ق-318 — true when every line of the cart is a digital product: nothing travels, so checkout
 * asks no address and charges no delivery. One physical line brings both back.
 */
export async function cartIsAllDigital(tx: Tx, variantIds: string[]): Promise<boolean> {
  if (!variantIds.length) return false;
  const variants = await tx.productVariant.findMany({
    where: { id: { in: variantIds }, deletedAt: null },
    select: { product: { select: { digitalKind: true } } },
  });
  return (
    variants.length === new Set(variantIds).size &&
    variants.every((variant) => variant.product.digitalKind !== null)
  );
}

/** How many things the order still waits for (codes short, or not yet paid). */
export async function owedCount(tx: Tx, storeId: string, orderId: string) {
  const lines = await owedLines(tx, storeId, orderId);
  return lines.reduce((sum, line) => sum + line.owed, 0);
}

/** Hands over what the order is still owed; returns how many things were handed now. */
export async function deliverOwed(tx: Tx, storeId: string, orderId: string): Promise<number> {
  let handed = 0;
  for (const { item, product, owed } of await owedLines(tx, storeId, orderId)) {
    const payloads =
      product.digitalKind === "content"
        ? [product.digitalContent as string]
        : await takeCodes(tx, storeId, product.id, orderId, owed);
    if (payloads.length === 0) continue;
    await tx.digitalDelivery.createMany({
      data: payloads.map((payload) => ({
        storeId,
        orderId,
        orderItemId: item.id,
        productName: item.productName,
        kind: product.digitalKind === "content" ? "content" : "code",
        payload,
      })),
    });
    handed += payloads.length;
  }
  if (handed > 0) await mailBuyer(tx, storeId, orderId);
  return handed;
}

async function takeCodes(tx: Tx, storeId: string, productId: string, orderId: string, n: number) {
  const rows = await tx.$queryRaw<{ id: string; code: string }[]>`
    SELECT id, code FROM digital_codes
    WHERE store_id = ${storeId}::uuid AND product_id = ${productId}::uuid AND status = 'available'
    ORDER BY created_at, id
    LIMIT ${n}
    FOR UPDATE SKIP LOCKED`;
  if (rows.length === 0) return [];
  await tx.digitalCode.updateMany({
    where: { id: { in: rows.map((row) => row.id) } },
    data: { status: "delivered", orderId, deliveredAt: new Date() },
  });
  return rows.map((row) => row.code);
}

async function mailBuyer(tx: Tx, storeId: string, orderId: string) {
  const order = await tx.storeOrder.findFirst({
    where: { id: orderId, storeId },
    select: {
      orderNumber: true,
      customerEmail: true,
      viaMarket: true,
      store: { select: { name: true, slug: true } },
    },
  });
  if (!order?.customerEmail) return;
  const delivered = await tx.digitalDelivery.count({ where: { orderId } });
  await tx.notificationOutbox.create({
    data: {
      storeId,
      eventType: "order.digital_delivered",
      recipientKind: "customer",
      channel: "email",
      recipient: order.customerEmail,
      // One mail per hand-over, however often a trigger fires for the same one.
      dedupeKey: `order.digital_delivered:${orderId}:${delivered}`,
      payload: {
        orderNumber: order.orderNumber,
        storeName: order.store.name,
        path: order.viaMarket
          ? `/market/orders/${orderId}`
          : `/store/${encodeURIComponent(order.store.slug)}/account/orders/${orderId}`,
      },
    },
  });
  signalOutboxWork();
}

/**
 * A cancelled or rejected order gives its reservation back, which returns the units to sale. A
 * code already handed over cannot come back, so the stock it stood for is taken away here.
 */
export async function settleDigitalOnCancel(tx: Tx, storeId: string, orderId: string) {
  const gone = await tx.digitalCode.groupBy({
    by: ["productId"],
    where: { storeId, orderId, status: "delivered" },
    _count: { _all: true },
  });
  for (const row of gone) {
    const product = await tx.product.findFirst({
      where: { id: row.productId, storeId },
      select: { id: true, variants: { select: { id: true, isDefault: true } } },
    });
    if (product)
      await moveStock(tx, storeId, product, -row._count._all, "digital_delivered_cancelled");
  }
}

/** What the buyer of this order has received; nothing before it is paid. */
export async function receivedItems(db: Tx, storeId: string, orderId: string) {
  return db.digitalDelivery.findMany({
    where: { storeId, orderId },
    select: { productName: true, kind: true, payload: true, createdAt: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}
