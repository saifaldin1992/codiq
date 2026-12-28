/**
 * ق-315 — an approved exchange: the delivered order and its money stay as they are, and a new
 * order goes out at no price with the same lines. It is an ordinary order from here on — `new`,
 * reserved stock, the courier, the state machine — with source `exchange`, so no report counts
 * it as a sale. Its stock is held, taken and let go as any order's (ق-479). It is checked under
 * the variants' locks; a shelf that cannot cover it is refused, and the caller's transaction
 * (which flipped the request) rolls back with it.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { domainEvents } from "../../events/domain-events.js";
import { nextOrderNumber } from "../order-number.js";
import { perOption } from "../storefront/order-lines.js";

type Tx = Prisma.TransactionClient;
type Shelf = { id: string; product_id: string; available: number };

async function lockShelf(tx: Tx, storeId: string, variantIds: string[]) {
  const ids = Prisma.join([...variantIds].sort().map((id) => Prisma.sql`${id}::uuid`));
  const rows = await tx.$queryRaw<Shelf[]>(Prisma.sql`
    SELECT v.id, v.product_id,
           (v.stock_quantity - COALESCE((SELECT SUM(r.quantity) FROM inventory_reservations r
              WHERE r.variant_id = v.id AND r.status = 'active'), 0))::int AS available
      FROM product_variants v
     WHERE v.store_id = ${storeId}::uuid AND v.id IN (${ids}) AND v.deleted_at IS NULL
     ORDER BY v.product_id ASC, v.id ASC
       FOR UPDATE OF v`);
  return new Map(rows.map((row) => [row.id, row]));
}

type Actor = { kind: string; id: string };

/** Every line's variant, locked, must cover its quantity — or none of it is sent. */
async function assertShelfCovers(tx: Tx, storeId: string, lines: Array<OrderLine>) {
  const wanted = new Map<string, number>();
  for (const item of lines)
    wanted.set(item.variantId!, (wanted.get(item.variantId!) ?? 0) + item.quantity);
  const shelf = await lockShelf(tx, storeId, Array.from(wanted.keys()));
  const short = Array.from(wanted).filter(([id, qty]) => (shelf.get(id)?.available ?? 0) < qty);
  if (!lines.length || short.length)
    throw new HttpError(422, "EXCHANGE_STOCK_SHORT", "لا يكفي المخزون لإرسال البديل الآن.", {
      lines: short.map(([variantId, quantity]) => ({
        variantId,
        quantity,
        available: shelf.get(variantId)?.available ?? 0,
      })),
    });
  return shelf;
}
type OrderLine = Prisma.OrderItemGetPayload<object>;

/** The replacement's stock is held like any new order's, until it is delivered or cancelled. */
async function holdStock(
  tx: Tx,
  ids: { storeId: string; orderId: string },
  lines: OrderLine[],
  shelf: Map<string, Shelf>
) {
  await tx.inventoryReservation.createMany({
    data: perOption(lines.map((item) => ({ ...item, variantId: item.variantId! }))).map((item) => ({
      ...ids,
      productId: shelf.get(item.variantId!)!.product_id,
      variantId: item.variantId,
      quantity: item.quantity,
      status: "active",
    })),
  });
}

async function createExchangeOrder(
  tx: Tx,
  ctx: { storeId: string; actor: Actor; orderId: string }
) {
  const { storeId, actor } = ctx;
  const original = await tx.storeOrder.findFirstOrThrow({
    where: { id: ctx.orderId, storeId },
    include: { items: true },
  });
  const lines = original.items.filter((item) => item.variantId);
  const shelf = await assertShelfCovers(tx, storeId, lines);
  const order = await tx.storeOrder.create({
    data: {
      storeId,
      customerId: original.customerId,
      orderNumber: await nextOrderNumber(tx, storeId),
      status: "new",
      fulfilment: original.fulfilment,
      customerName: original.customerName,
      customerEmail: original.customerEmail,
      recipientPhone: original.recipientPhone,
      secondPhone: original.secondPhone,
      shippingGovernorate: original.shippingGovernorate,
      shippingAddressLine1: original.shippingAddressLine1,
      shippingAddressLine2: original.shippingAddressLine2,
      shippingLandmark: original.shippingLandmark,
      totalIqd: 0,
      paymentStatus: "paid",
      paymentMethodCode: "cod",
      source: "exchange",
      viaMarket: original.viaMarket,
      updatedByKind: actor.kind,
      items: {
        create: lines.map((item) => ({
          productId: item.productId,
          variantId: item.variantId,
          sku: item.sku,
          productName: item.productName,
          variantName: item.variantName,
          quantity: item.quantity,
          unitPriceIqd: 0,
          lineTotalIqd: 0,
          addons: item.addons ?? [], // named so it is packed as the first one was
        })),
      },
      statusEvents: {
        create: {
          storeId,
          fromStatus: null,
          toStatus: "new",
          actorKind: actor.kind,
          actorId: actor.id,
          note: `استبدال للطلب ${original.orderNumber} (ق-315).`,
        },
      },
    },
    select: { id: true, orderNumber: true },
  });
  await holdStock(tx, { storeId, orderId: order.id }, lines, shelf);
  return order;
}

/** Approving an exchange request: the replacement order, named on the request. */
export async function sendExchange(
  tx: Tx,
  ctx: { storeId: string; actor: Actor; request: { id: string; orderId: string } }
) {
  const { storeId, actor, request } = ctx;
  await lockDelivered(tx, storeId, request.orderId);
  const exchange = await createExchangeOrder(tx, { storeId, actor, orderId: request.orderId });
  await tx.returnRequest.update({
    where: { id: request.id },
    data: { exchangeOrderId: exchange.id },
  });
  return exchange;
}

/** The replacements sent for these orders, and the ones sent for those, down to the last. */
async function replacementsOf(tx: Tx, storeId: string, orderId: string) {
  const found: string[] = [];
  let asked = [orderId];
  while (asked.length) {
    const sent = await tx.returnRequest.findMany({
      where: { storeId, orderId: { in: asked }, exchangeOrderId: { not: null } },
      select: { exchangeOrderId: true },
    });
    asked = sent.map((row) => row.exchangeOrderId!).filter((id) => !found.includes(id));
    found.push(...asked);
  }
  return found;
}

/** Sent, and not with the customer yet. */
const ON_ITS_WAY = ["new", "processing", "preparation", "out_for_delivery"];

/** ق-557 — while a replacement is on its way, the money of its order does not go back. */
export async function refuseWhileReplacementTravels(tx: Tx, storeId: string, orderId: string) {
  const sent = await replacementsOf(tx, storeId, orderId);
  if (!sent.length) return;
  const going = await tx.storeOrder.findFirst({
    where: { storeId, id: { in: sent }, status: { in: ON_ITS_WAY } },
    select: { orderNumber: true },
  });
  if (going)
    throw new HttpError(
      409,
      "REPLACEMENT_ON_ITS_WAY",
      `بديل هذا الطلب (${going.orderNumber}) لم يصل إلى الزبون بعد. ` +
        "ألغِ البديل أو سجّل رجوعه أولاً، ثم أعد المحاولة."
    );
}

/** ق-557 — an exchange stands on a delivered order; its lock keeps a return at that moment out. */
async function lockDelivered(tx: Tx, storeId: string, orderId: string) {
  const [order] = await tx.$queryRaw<{ status: string }[]>(Prisma.sql`
    SELECT status FROM store_orders
     WHERE id = ${orderId}::uuid AND store_id = ${storeId}::uuid FOR UPDATE`);
  if (order?.status !== "completed")
    throw new HttpError(
      409,
      "ORDER_NOT_EXCHANGEABLE",
      "الاستبدال لطلب مستلَم لم يُرجَع. حالة هذا الطلب تغيّرت."
    );
}

/**
 * ق-479 — what an exchange brings back. The customer hands over the pieces he holds when their
 * replacement reaches him, and the last ones he holds when the order is returned: they wait in
 * «فحص المرتجعات» like any returned piece. Only pieces that left the shelf and did not come back
 * yet, so one is never queued twice; nothing digital, which is never handed back.
 */
export async function queueSwappedPieces(
  tx: Tx,
  storeId: string,
  order: { id: string; source: string },
  toStatus: string
) {
  let root = toStatus === "returned" ? order.id : null;
  if (toStatus === "completed" && order.source === "exchange") {
    const request = await tx.returnRequest.findFirst({
      where: { storeId, exchangeOrderId: order.id },
      select: { orderId: true },
    });
    root = request?.orderId ?? null;
  }
  if (!root) return;
  const held = [root, ...(await replacementsOf(tx, storeId, root))].filter((id) => id !== order.id);
  if (!held.length) return;
  await tx.inventoryReservation.updateMany({
    where: {
      storeId,
      orderId: { in: held },
      status: "consumed",
      returnDisposition: "not_returned",
      product: { digitalKind: null },
    },
    data: { returnDisposition: "pending_inspection", returnedAt: new Date() },
  });
}

/** After commit: the replacement is a new order like any other. */
export function announceExchange(storeId: string, order: { id: string; orderNumber: string }) {
  domainEvents.emit("order.created", {
    storeId,
    orderId: order.id,
    orderNumber: order.orderNumber,
    source: "exchange",
    totalIqd: 0,
  });
}

/** The merchant's queue names each exchange's replacement order beside the request. */
export async function withExchangeOrders<T extends { exchangeOrderId: string | null }>(
  db: { storeOrder: Tx["storeOrder"] },
  storeId: string,
  rows: T[]
) {
  const ids = rows.flatMap((row) => (row.exchangeOrderId ? [row.exchangeOrderId] : []));
  const orders = ids.length
    ? await db.storeOrder.findMany({
        where: { storeId, id: { in: ids } },
        select: { id: true, orderNumber: true, status: true },
      })
    : [];
  const byId = new Map(orders.map((order) => [order.id, order]));
  return rows.map((row) => ({
    ...row,
    exchangeOrder: row.exchangeOrderId ? (byId.get(row.exchangeOrderId) ?? null) : null,
  }));
}
