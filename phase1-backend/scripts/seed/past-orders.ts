/** Orders a made-up store has already had, each with its trail and the ledger lines it leaves. */
import type { Prisma } from "@prisma/client";
import { daysAgo } from "./days.js";
import type { Shelved } from "./shelf.js";

export interface PastOrder {
  number: string;
  status: string;
  daysAgo: number;
  /** Whose order it is; null for a buyer the store keeps no row of. */
  customerId: string | null;
  customerName: string;
  phone: string;
  governorate: string;
  addressLine1: string;
  landmark?: string;
  lines: { sku: string; quantity: number }[];
  /** The code used, a percentage of the goods. */
  coupon?: { id: string; code: string; percentOff: number };
  paymentStatus?: "paid" | "unpaid";
  courierName?: string;
}
interface PastStore {
  id: string;
  plan: { code: string; commissionBps: number };
  bySku: Map<string, Shelved>;
  /** Governorate → what delivery costs there. */
  rates: ReadonlyMap<string, number>;
}
type Db = Prisma.TransactionClient;

const STEP_MS = 6 * 60 * 60 * 1000;
/** The status trail an order of each status would really have walked. */
const STATUS_PATHS: Record<string, string[]> = {
  new: [],
  processing: ["processing"],
  preparation: ["processing", "preparation"],
  out_for_delivery: ["processing", "preparation", "out_for_delivery"],
  completed: ["processing", "preparation", "out_for_delivery", "completed"],
  returned: ["processing", "preparation", "out_for_delivery", "completed", "returned"],
  cancelled: ["cancelled"],
  rejected: ["rejected"],
};
const afterSteps = (placedAt: Date, steps: number) =>
  new Date(Math.min(placedAt.valueOf() + steps * STEP_MS, Date.now()));

function priced(store: PastStore, order: PastOrder) {
  const lines = order.lines.map(({ sku, quantity }) => {
    const choice = store.bySku.get(sku);
    if (!choice)
      throw new Error(`Order ${order.number} asks for ${sku}, which is not on the shelf`);
    return { sku, quantity, choice, lineTotalIqd: choice.priceIqd * quantity };
  });
  const subtotalIqd = lines.reduce((sum, line) => sum + line.lineTotalIqd, 0);
  const discountIqd = Math.floor((subtotalIqd * (order.coupon?.percentOff ?? 0)) / 100);
  const deliveryFeeIqd = store.rates.get(order.governorate) ?? 5_000;
  const totalIqd = subtotalIqd - discountIqd + deliveryFeeIqd;
  return { lines, money: { subtotalIqd, discountIqd, deliveryFeeIqd, totalIqd } };
}
type Priced = ReturnType<typeof priced>;

/** The order itself, with its lines. */
function writeOrder(db: Db, store: PastStore, order: PastOrder, priced: Priced, placedAt: Date) {
  const path = STATUS_PATHS[order.status] ?? [];
  const onItsWay = path.indexOf("out_for_delivery");
  const moved = order.status !== "new";
  return db.storeOrder.create({
    data: {
      storeId: store.id,
      customerId: order.customerId,
      orderNumber: order.number,
      status: order.status,
      customerName: order.customerName,
      recipientPhone: order.phone,
      shippingGovernorate: order.governorate,
      shippingAddressLine1: order.addressLine1,
      shippingLandmark: order.landmark ?? null,
      ...priced.money,
      couponId: order.coupon?.id ?? null,
      couponCode: order.coupon?.code ?? null,
      paymentStatus: order.paymentStatus ?? "unpaid",
      paymentMethodCode: "cod",
      source: order.customerId ? "storefront" : "legacy",
      courierName: order.courierName ?? null,
      handedOverAt:
        order.courierName && onItsWay !== -1 ? afterSteps(placedAt, onItsWay + 1) : null,
      version: 1 + path.length,
      statusUpdatedAt: moved ? daysAgo(Math.max(0, order.daysAgo - 1), 15) : placedAt,
      updatedByKind: moved ? "merchant" : null,
      createdAt: placedAt,
      items: {
        create: priced.lines.map(({ sku, quantity, choice, lineTotalIqd }) => ({
          productId: choice.productId,
          variantId: choice.id,
          productName: choice.productName,
          variantName: choice.variantName,
          sku,
          quantity,
          unitPriceIqd: choice.priceIqd,
          lineTotalIqd,
          createdAt: placedAt,
        })),
      },
    },
    select: { id: true },
  });
}

async function writeTrail(
  db: Db,
  storeId: string,
  orderId: string,
  order: PastOrder,
  placedAt: Date
) {
  const first = { storeId, orderId, fromStatus: null, toStatus: "new", createdAt: placedAt };
  const actorKind = order.customerId ? "customer" : "merchant";
  await db.orderStatusEvent.create({ data: { ...first, actorKind } });
  let fromStatus = "new";
  for (const [index, toStatus] of (STATUS_PATHS[order.status] ?? []).entries()) {
    const createdAt = afterSteps(placedAt, index + 1);
    const step = { storeId, orderId, fromStatus, toStatus, actorKind: "merchant", createdAt };
    await db.orderStatusEvent.create({ data: step });
    fromStatus = toStatus;
  }
}

/**
 * Finance mirrors the real lifecycle: completion books the DISCOUNTED subtotal with the plan's
 * commission as it was, and a return books its reversal.
 */
async function writeLedger(
  db: Db,
  store: PastStore,
  orderId: string,
  order: PastOrder,
  at: { money: Priced["money"]; placedAt: Date }
) {
  if (order.status !== "completed" && order.status !== "returned") return 0;
  const { code: planCode, commissionBps } = store.plan;
  const subtotalIqd = at.money.subtotalIqd - at.money.discountIqd;
  const booked = {
    storeId: store.id,
    orderId,
    subtotalIqd,
    deliveryFeeIqd: at.money.deliveryFeeIqd,
    commissionIqd: Math.round((subtotalIqd * commissionBps) / 10_000),
    commissionBps,
    planCode,
  };
  const completedAt = afterSteps(at.placedAt, 4);
  await db.ledgerEntry.create({
    data: { ...booked, entryType: "order_completed", createdAt: completedAt },
  });
  if (order.status === "completed") return 1;
  await db.ledgerEntry.create({
    data: {
      ...booked,
      entryType: "order_returned",
      note: "automatic_return_reversal",
      createdAt: afterSteps(completedAt, 8),
    },
  });
  return 2;
}

/** Writes the orders, oldest first as given; answers how many ledger lines they left. */
export async function placePastOrders(db: Db, store: PastStore, orders: PastOrder[]) {
  let ledgerEntries = 0;
  for (const order of orders) {
    const placedAt = daysAgo(order.daysAgo, 9 + (order.daysAgo % 8));
    const costs = priced(store, order);
    const { id: orderId } = await writeOrder(db, store, order, costs, placedAt);
    await writeTrail(db, store.id, orderId, order, placedAt);
    if (order.coupon && order.customerId)
      await db.couponRedemption.create({
        data: {
          storeId: store.id,
          couponId: order.coupon.id,
          orderId,
          customerId: order.customerId,
          discountIqd: costs.money.discountIqd,
          waivedDeliveryFeeIqd: 0,
          createdAt: placedAt,
        },
      });
    ledgerEntries += await writeLedger(db, store, orderId, order, { money: costs.money, placedAt });
  }
  return ledgerEntries;
}
