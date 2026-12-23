/**
 * Digital products, the hand-over. Owed per order line: one code per unit for a «codes» product,
 * the content once for a «content» product. `deliverOwed` hands over whatever is still owed and
 * nothing twice, so every moment that means «paid» may call it:
 *
 *   · a card payment confirmed (market-payments);
 *   · the order completed — the courier collected the cash (the order state machine);
 *   · the merchant confirming he received the money (the deliver route).
 *
 * The order is locked first and then the product's stock (ق-426), so two hand-overs of one order
 * hand it over once and two orders never share a code; the database holds both as unique. Codes
 * go oldest first. A line short of codes is handed what there is; the rest follows the next time
 * it is called, after the merchant uploads more. Until then the order says it is owed (ق-432): it
 * stands in «بحاجة لإجراء» and the merchant is told once.
 *
 * The buyer is told by mail with a LINK to his order, never the codes: a code is money, and the
 * outbox row and the mail provider's logs would otherwise hold it for as long as they keep mail.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { signalOutboxWork } from "../jobs/outbox-signal.js";
import { openCode, refuseWhileCodesClosed, syncCodeStock, takeCodes } from "./digital-codes.js";
import { RESERVATION_EXPIRY_RELEASE_REASON } from "./reservation-expiry-job.js";

type Tx = Prisma.TransactionClient;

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
  // By product, as checkout locks them, so two orders never wait for each other.
  items.sort((a, b) => (a.productId as string).localeCompare(b.productId as string));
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
 * asks no address and charges no delivery. One physical line brings both back. A cart holding
 * codes is refused while selling them is closed (ق-426).
 */
export async function cartIsAllDigital(tx: Tx, variantIds: string[]): Promise<boolean> {
  if (!variantIds.length) return false;
  const variants = await tx.productVariant.findMany({
    where: { id: { in: variantIds }, deletedAt: null },
    select: { product: { select: { digitalKind: true } } },
  });
  const kinds = variants.map((variant) => variant.product.digitalKind);
  if (kinds.includes("codes")) await refuseWhileCodesClosed(tx);
  return kinds.length === new Set(variantIds).size && kinds.every((kind) => kind !== null);
}

/** How many things the order still waits for (codes short, or not yet paid). */
export async function owedCount(tx: Tx, storeId: string, orderId: string) {
  const lines = await owedLines(tx, storeId, orderId);
  return lines.reduce((sum, line) => sum + line.owed, 0);
}

const CLOSED = ["cancelled", "rejected", "returned"];

/** The order's status, read under its lock; null when the store has no such order. */
export async function lockedOrderStatus(tx: Tx, storeId: string, orderId: string) {
  const [order] = await tx.$queryRaw<{ status: string }[]>`
    SELECT status FROM store_orders
     WHERE id = ${orderId}::uuid AND store_id = ${storeId}::uuid FOR UPDATE`;
  return order ? { status: order.status, closed: CLOSED.includes(order.status) } : null;
}

/** Hands over what the order is still owed; returns how many things were handed now. */
export async function deliverOwed(tx: Tx, storeId: string, orderId: string): Promise<number> {
  const order = await lockedOrderStatus(tx, storeId, orderId);
  if (!order || order.closed) return 0;
  let handed = 0;
  let short = 0;
  for (const { item, product, owed } of await owedLines(tx, storeId, orderId)) {
    const isCode = product.digitalKind === "codes";
    const things = isCode
      ? await takeCodes(tx, { storeId, orderId }, product.id, owed)
      : [{ id: null, payload: product.digitalContent as string }];
    short += owed - things.length;
    if (things.length === 0) continue;
    await tx.digitalDelivery.createMany({
      data: things.map((thing, index) => ({
        storeId,
        orderId,
        orderItemId: item.id,
        unit: item._count.digitalDeliveries + index + 1,
        productName: item.productName,
        kind: isCode ? "code" : "content",
        codeId: thing.id,
        payload: thing.payload,
      })),
    });
    handed += things.length;
  }
  if (handed > 0) await mailBuyer(tx, storeId, orderId);
  const told = await tx.storeOrder.updateMany({
    where: { id: orderId, storeId, codesOwed: short === 0 },
    data: { codesOwed: short > 0 },
  });
  if (short > 0 && told.count === 1) await mailMerchant(tx, storeId, orderId, short);
  return handed;
}

async function mailMerchant(tx: Tx, storeId: string, orderId: string, short: number) {
  const { orderNumber, store } = await tx.storeOrder.findFirstOrThrow({
    where: { id: orderId, storeId },
    select: {
      orderNumber: true,
      store: { select: { name: true, merchant: { select: { email: true } } } },
    },
  });
  await tx.notificationOutbox.create({
    data: {
      storeId,
      eventType: "order.codes_owed",
      orderId,
      recipientKind: "merchant",
      channel: "email",
      recipient: store.merchant.email,
      payload: {
        orderNumber,
        storeName: store.name,
        short,
        path: `/merchant/dashboard/orders/${orderId}`,
      },
    },
  });
  signalOutboxWork();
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
 * What a change of the order's status does to its digital lines, before the physical ones settle
 * (`settleStorefrontReservations`). Returns the products settled here.
 *
 *   completed   the money is in: hand over what is owed. A codes product's stock follows its codes;
 *               an order still short of codes does not complete.
 *   cancelled, rejected, returned   the units nobody received go back to sale. What was handed over
 *               is known to its buyer: it never returns to stock and there is nothing to inspect.
 */
export async function settleDigital(tx: Tx, storeId: string, orderId: string, toStatus: string) {
  const completed = toStatus === "completed";
  if (!completed && !CLOSED.includes(toStatus)) return [];
  if (completed) await deliverOwed(tx, storeId, orderId);
  const reserved = await tx.inventoryReservation.findMany({
    where: { storeId, orderId, product: { digitalKind: { not: null } } },
    select: { productId: true, product: { select: { digitalKind: true } } },
    orderBy: { productId: "asc" },
  });
  const codes = reserved.filter((row) => row.product.digitalKind === "codes");
  // A content product's stock is a number the merchant set: a sale and a cancel move it as usual.
  const settled = (toStatus === "returned" ? reserved : codes).map((row) => row.productId);
  if (settled.length === 0) return [];
  const owed = completed ? await owedLines(tx, storeId, orderId) : [];
  if (owed.length > 0)
    throw new HttpError(
      422,
      "INSUFFICIENT_AVAILABLE_STOCK",
      "الرموز المتوفّرة أقلّ من المطلوب؛ أضف رموزاً ثمّ أكمل الطلب."
    );
  const at = new Date();
  await tx.inventoryReservation.updateMany({
    where: {
      storeId,
      orderId,
      productId: { in: settled },
      OR: [
        { status: "active" },
        ...(completed
          ? [{ status: "released", releaseReason: RESERVATION_EXPIRY_RELEASE_REASON }]
          : []),
      ],
    },
    data: completed
      ? { status: "consumed", consumedAt: at }
      : { status: "released", releaseReason: toStatus, releasedAt: at },
  });
  for (const { productId } of codes)
    await syncCodeStock(
      tx,
      storeId,
      productId,
      completed ? "digital_codes_sold" : "digital_codes_closed"
    );
  return settled;
}

/** What the buyer of this order has received; nothing before it is paid. */
export async function receivedItems(db: Tx, storeId: string, orderId: string) {
  const items = await db.digitalDelivery.findMany({
    where: { storeId, orderId },
    select: { productName: true, kind: true, payload: true, createdAt: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return items.map((item) => ({
    ...item,
    payload: item.kind === "code" ? openCode(item.payload) : item.payload,
  }));
}
