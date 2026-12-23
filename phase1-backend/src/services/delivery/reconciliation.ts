/**
 * Delivery and cash on delivery — reconciliation. Split verbatim from delivery.service.ts
 * (review batch 4, ت-٥); delivery.service.ts re-exports what it always exported.
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { keysetWhere } from "../list-page.js";
import { HttpError } from "../../auth/auth.errors.js";
import {
  windowFrom,
  MANIFEST_PAGE_SIZE,
  deliverySelect,
  COD_COLLECT_BATCH_LIMIT,
  cashAtDoorIqd,
  cashAtDoorWhere,
} from "./fields.js";

interface CourierReconciliationRow {
  courierName: string;
  handedOver: number;
  delivered: number;
  returned: number;
  inTransit: number;
  /** Cash the courier collected and did not give back: Σ cashAtDoorIqd over what was delivered. */
  collectedIqd: number;
  /** Of that, what the merchant has marked as received from the courier. */
  receivedIqd: number;
  /** collectedIqd − receivedIqd: what this window's parcels still owe him. */
  outstandingIqd: number;
}

const PARCEL = {
  id: true,
  orderNumber: true,
  status: true,
  totalIqd: true,
  deliveryFeeIqd: true,
  paymentMethodCode: true,
  receivedIqd: true,
  version: true,
  ...deliverySelect,
} satisfies Prisma.StoreOrderSelect;

/**
 * An order that goes somewhere. One of digital products alone was placed with no address (ق-318):
 * no company carries it, so no company holds its money.
 */
const TRAVELS = {
  OR: [
    { shippingGovernorate: { not: null } },
    { items: { none: {} } },
    { items: { some: { OR: [{ productId: null }, { product: { digitalKind: null } }] } } },
  ],
} satisfies Prisma.StoreOrderWhereInput;

/** ق-413: the ledger's word that the order was delivered, which a return does not take back. */
const WAS_DELIVERED = { entryType: "order_completed" } as const;
const MOVED_PARCEL = {
  ...PARCEL,
  ledgerEntries: { where: WAS_DELIVERED, select: { id: true }, take: 1 },
} satisfies Prisma.StoreOrderSelect;
type MovedParcel = Prisma.StoreOrderGetPayload<{ select: typeof MOVED_PARCEL }>;

const WAY = { completed: "delivered", returned: "returned" } as const;

/** One handed-over parcel, folded into its courier's row. */
function foldOrder(byCourier: Map<string, CourierReconciliationRow>, order: MovedParcel) {
  const name = order.courierName ?? "—";
  const row = byCourier.get(name) ?? {
    courierName: name,
    handedOver: 0,
    delivered: 0,
    returned: 0,
    inTransit: 0,
    collectedIqd: 0,
    receivedIqd: 0,
    outstandingIqd: 0,
  };
  row.handedOver += 1;
  row[WAY[order.status as keyof typeof WAY] ?? "inTransit"] += 1;
  const paidAtDoor = order.status === "completed" || order.ledgerEntries.length > 0;
  if (paidAtDoor && !order.codRefundedAt) {
    const cash = cashAtDoorIqd(order);
    row.collectedIqd += cash;
    if (order.codCollectedAt) row.receivedIqd += cash;
  }
  row.outstandingIqd = row.collectedIqd - row.receivedIqd;
  byCourier.set(name, row);
}

/** The window's totals across every courier. */
function sumCouriers(couriers: CourierReconciliationRow[]) {
  return couriers.reduce(
    (sum, row) => ({
      handedOver: sum.handedOver + row.handedOver,
      delivered: sum.delivered + row.delivered,
      collectedIqd: sum.collectedIqd + row.collectedIqd,
      receivedIqd: sum.receivedIqd + row.receivedIqd,
      outstandingIqd: sum.outstandingIqd + row.outstandingIqd,
    }),
    { handedOver: 0, delivered: 0, collectedIqd: 0, receivedIqd: 0, outstandingIqd: 0 }
  );
}

/**
 * ق-413 — the orders whose cash is still with whoever delivered them: delivered (a return after it
 * does not take the money back), cash paid at the door, and no word yet from the merchant. It has
 * no window: a parcel of last season is still a debt. A sale at the till and a pick-up at the store
 * put the cash straight in his hands, and digital products are in nobody's.
 */
function cashOutThere(db: PrismaClient, storeId: string): Prisma.StoreOrderWhereInput {
  return {
    storeId,
    source: { not: "pos" },
    fulfilment: { not: "pickup" },
    codCollectedAt: null,
    codRefundedAt: null,
    AND: [
      {
        OR: [
          { status: "completed" },
          { status: "returned", ledgerEntries: { some: WAS_DELIVERED } },
        ],
      },
      { OR: cashAtDoorWhere(db.storeOrder.fields) },
      TRAVELS,
    ],
  };
}

const oldest = (dates: (Date | null)[]) =>
  new Date(Math.min(...dates.flatMap((date) => (date ? [date.valueOf()] : []))));

/**
 * ق-408: what each company holds of his money now. The cash is a sum of columns for one payment
 * method, so the database adds and `cashAtDoorIqd` reads the total. A null name is the line of the
 * orders nobody wrote a courier on (ق-413).
 */
async function heldByCouriers(db: PrismaClient, storeId: string) {
  const groups = await db.storeOrder.groupBy({
    by: ["courierName", "paymentMethodCode"],
    where: cashOutThere(db, storeId),
    _sum: { totalIqd: true, deliveryFeeIqd: true, receivedIqd: true },
    _min: { handedOverAt: true, statusUpdatedAt: true },
  });
  const held = new Map<
    string | null,
    { courierName: string | null; heldIqd: number; since: Date }
  >();
  for (const { courierName, paymentMethodCode, _sum, _min } of groups) {
    const cash = cashAtDoorIqd({
      paymentMethodCode,
      totalIqd: _sum.totalIqd ?? 0,
      deliveryFeeIqd: _sum.deliveryFeeIqd ?? 0,
      receivedIqd: _sum.receivedIqd ?? 0,
    });
    const row = held.get(courierName);
    held.set(courierName, {
      courierName,
      heldIqd: cash + (row?.heldIqd ?? 0),
      since: oldest([row?.since ?? null, _min.handedOverAt ?? _min.statusUpdatedAt]),
    });
  }
  return Array.from(held.values()).sort((a, b) => b.heldIqd - a.heldIqd);
}

/**
 * The orders behind that number, for the merchant to tick off against the courier's envelope:
 * newest first, capped at the 200 one mark accepts — mark, refresh, and the next 200 surface —
 * with the true count beside them, so the screen never implies this is all there is.
 */
async function outstandingParcels(db: PrismaClient, storeId: string, courier: string | null) {
  const where = {
    ...cashOutThere(db, storeId),
    ...(courier ? { courierName: courier } : {}),
  };
  const [outstandingTotal, rows] = await Promise.all([
    db.storeOrder.count({ where }),
    db.storeOrder.findMany({
      where,
      orderBy: [{ statusUpdatedAt: "desc" }, { id: "desc" }],
      take: COD_COLLECT_BATCH_LIMIT,
      select: { ...PARCEL, statusUpdatedAt: true },
    }),
  ]);
  return {
    outstandingTotal,
    outstanding: rows.map((row) => ({
      id: row.id,
      orderNumber: row.orderNumber,
      courierName: row.courierName,
      trackingNumber: row.trackingNumber,
      /** When it left; without a courier's name, when it was delivered. */
      handedOverAt: row.handedOverAt ?? row.statusUpdatedAt,
      totalIqd: row.totalIqd,
      codIqd: cashAtDoorIqd(row),
      returned: row.status === "returned",
      version: row.version,
    })),
  };
}

/** Per courier: how many of the window's parcels went where, and their cash. */
async function movement(
  db: PrismaClient,
  storeId: string,
  { from, to, courier }: ReturnType<typeof windowFrom>
) {
  const byCourier = new Map<string, CourierReconciliationRow>();
  let cursor: { handedOverAt: Date; id: string } | undefined;
  for (;;) {
    const page = await db.storeOrder.findMany({
      where: {
        storeId,
        AND: [TRAVELS, { handedOverAt: { gte: from, lte: to } }],
        ...(courier ? { courierName: courier } : {}),
        ...keysetWhere(
          "handedOverAt",
          "desc",
          cursor && { value: cursor.handedOverAt.toISOString(), id: cursor.id }
        ),
      },
      orderBy: [{ handedOverAt: "desc" }, { id: "desc" }],
      take: MANIFEST_PAGE_SIZE,
      select: MOVED_PARCEL,
    });
    for (const order of page) foldOrder(byCourier, order);
    if (page.length < MANIFEST_PAGE_SIZE) break;
    const last = page[page.length - 1]!;
    cursor = { handedOverAt: last.handedOverAt!, id: last.id };
  }
  return Array.from(byCourier.values()).sort(
    (a, b) =>
      b.outstandingIqd - a.outstandingIqd || a.courierName.localeCompare(b.courierName, "ar")
  );
}

/**
 * Two answers on one screen. What the couriers hold for him now, and the orders behind it, have no
 * window. The movement — how many parcels went out, came back delivered or returned, or are still
 * in transit, and their cash — is a report over a bounded window: it walks the window in pages and
 * folds, so a store with thousands of parcels a month still gets one answer.
 */
export async function codReconciliation(storeId: string, query: Record<string, unknown>) {
  const window = windowFrom(query);
  const db = await dbForStore(storeId);
  const [couriers, heldNow, parcels] = await Promise.all([
    movement(db, storeId, window),
    heldByCouriers(db, storeId),
    outstandingParcels(db, storeId, window.courier),
  ]);
  return {
    window: {
      from: window.from.toISOString(),
      to: window.to.toISOString(),
      courier: window.courier,
    },
    couriers,
    totals: sumCouriers(couriers),
    heldNow,
    heldNowIqd: heldNow.reduce((sum, row) => sum + row.heldIqd, 0),
    ...parcels,
  };
}

/** Where the cash went, in the merchant's word: to him, or back to the shopper. */
const OUTCOMES = {
  received: { of: {}, mark: () => ({ codCollectedAt: new Date() }) },
  refunded: { of: { status: "returned" }, mark: () => ({ codRefundedAt: new Date() }) },
} as const;

const invalidBatch = (message: string) => new HttpError(422, "INVALID_COD_BATCH", message);

/**
 * «استلمت النقد» or «رجع للزبون»: the merchant's own act, once per order. The write is idempotent
 * and partial by design — a batch that names an order already marked, or one that brought no cash,
 * simply does not count it, and the answer says how many it did mark so the screen can say the
 * rest. Only a returned order's cash can have gone back to the shopper.
 */
export async function markCodCollected(
  storeId: string,
  body: { orderIds: unknown[]; outcome?: keyof typeof OUTCOMES }
) {
  const raw = body.orderIds;
  if (raw.length === 0) throw invalidBatch("اختر طلباً واحداً على الأقل.");
  if (raw.length > COD_COLLECT_BATCH_LIMIT)
    throw invalidBatch(`حتى ${COD_COLLECT_BATCH_LIMIT} طلباً في المرة.`);
  const orderIds = raw.map((id) => {
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id))
      throw invalidBatch("أحد الطلبات المختارة غير صالح.");
    return id;
  });
  const outcome = OUTCOMES[body.outcome ?? "received"];
  const db = await dbForStoreWrite(storeId);
  const result = await db.storeOrder.updateMany({
    where: { ...cashOutThere(db, storeId), ...outcome.of, id: { in: orderIds } },
    data: outcome.mark(),
  });
  return { requested: orderIds.length, marked: result.count };
}
