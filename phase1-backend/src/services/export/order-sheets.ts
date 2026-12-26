/**
 * ق-429 — what happened to each order beside its lines: orders.csv has the lines and the money
 * the customer was asked for.
 */
import { numberState } from "../phone-codes/number-owner.js";
import { eachOrderPage, type CopySheet, type Reading } from "./sheet-walk.js";

const BY_TIME = [{ createdAt: "asc" }, { id: "asc" }] as const;
const inPage = ({ storeId }: Reading, ids: string[]) => ({
  where: { storeId, orderId: { in: ids } },
  orderBy: [...BY_TIME],
});

const details: CopySheet = {
  file: "order_details.csv",
  about: "ما لا يحمله ملفّ الطلبات: المصدر وملاحظة الزبون وما استُلم فعلاً وسبب الإلغاء",
  header: [
    "order_number",
    "source",
    "via_market",
    "fulfilment",
    "sold_at",
    "customer_note",
    "received_iqd",
    "received_method",
    "cod_collected_at",
    "cod_refunded_at",
    "cancel_reason",
    "prescription_status",
    "addons_json",
    "phone_check",
    "second_phone",
  ],
  rows: (reading) =>
    eachOrderPage(reading, async (ids, numberOf) => {
      const rows = await reading.db.storeOrder.findMany({
        where: { storeId: reading.storeId, id: { in: ids } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: { items: { select: { sku: true, addons: true } }, phoneCheck: true },
      });
      for (const row of rows) {
        const addons = row.items.filter((item) => JSON.stringify(item.addons) !== "[]");
        await reading.line([
          numberOf(row.id),
          row.source,
          row.viaMarket,
          row.fulfilment,
          row.soldAt,
          row.customerNote,
          row.receivedIqd,
          row.receivedMethod,
          row.codCollectedAt,
          row.codRefundedAt,
          row.cancelReasonCode,
          row.prescriptionStatus,
          addons.length ? JSON.stringify(addons) : "",
          numberState(row.phoneCheck),
          row.secondPhone,
        ]);
      }
    }),
};

const history: CopySheet = {
  file: "order_history.csv",
  about: "انتقال كلّ طلب من حال إلى حال، ومتى، ومن نقله",
  header: ["order_number", "created_at", "from_status", "to_status", "by", "reason", "note"],
  rows: (reading) =>
    eachOrderPage(reading, async (ids, numberOf) => {
      for (const row of await reading.db.orderStatusEvent.findMany(inPage(reading, ids)))
        await reading.line([
          numberOf(row.orderId),
          row.createdAt,
          row.fromStatus,
          row.toStatus,
          row.actorKind,
          row.reasonCode,
          row.note,
        ]);
    }),
};

const notes: CopySheet = {
  file: "order_notes.csv",
  about: "الملاحظات الداخليّة والوسوم على الطلبات، وما قاله الزبون عند التأكيد",
  header: ["order_number", "created_at", "kind", "by", "text"],
  rows: (reading) =>
    eachOrderPage(reading, async (ids, numberOf) => {
      for (const row of await reading.db.orderNote.findMany(inPage(reading, ids)))
        await reading.line([
          numberOf(row.orderId),
          row.createdAt,
          "note",
          row.authorKind,
          row.body,
        ]);
      for (const row of await reading.db.orderTag.findMany(inPage(reading, ids)))
        await reading.line([numberOf(row.orderId), row.createdAt, "tag", "", row.tag]);
      for (const row of await reading.db.orderContactMark.findMany(inPage(reading, ids)))
        await reading.line([
          numberOf(row.orderId),
          row.createdAt,
          "contact",
          row.actorKind,
          row.mark,
        ]);
    }),
};

const shipments: CopySheet = {
  file: "shipments.csv",
  about: "الشحنات: شركة التوصيل ورقم التتبّع ومتى سُلّمت ومتى وصل نقدها",
  header: [
    "order_number",
    "sequence",
    "courier_name",
    "tracking_number",
    "status",
    "handed_over_at",
    "cod_collected_at",
    "created_at",
  ],
  rows: (reading) =>
    eachOrderPage(reading, async (ids, numberOf) => {
      for (const row of await reading.db.shipment.findMany(inPage(reading, ids)))
        await reading.line([
          numberOf(row.orderId),
          row.sequence,
          row.courierName,
          row.trackingNumber,
          row.status,
          row.handedOverAt,
          row.codCollectedAt,
          row.createdAt,
        ]);
    }),
};

const returns: CopySheet = {
  file: "returns.csv",
  about: "طلبات الإرجاع والاستبدال وما تقرّر فيها",
  header: [
    "order_number",
    "created_at",
    "kind",
    "status",
    "reason",
    "decision_note",
    "decided_at",
    "exchange_order_number",
  ],
  rows: (reading) =>
    eachOrderPage(reading, async (ids, numberOf) => {
      const rows = await reading.db.returnRequest.findMany({
        ...inPage(reading, ids),
        include: { exchangeOrder: { select: { orderNumber: true } } },
      });
      for (const row of rows)
        await reading.line([
          numberOf(row.orderId),
          row.createdAt,
          row.kind,
          row.status,
          row.reason,
          row.decisionNote,
          row.decidedAt,
          row.exchangeOrder?.orderNumber,
        ]);
    }),
};

const ratings: CopySheet = {
  file: "order_ratings.csv",
  about: "تقييم الزبائن لتجربة الطلب والتوصيل",
  header: ["order_number", "created_at", "store_stars", "delivery_stars", "tags", "note"],
  rows: (reading) =>
    eachOrderPage(reading, async (ids, numberOf) => {
      for (const row of await reading.db.orderRating.findMany(inPage(reading, ids)))
        await reading.line([
          numberOf(row.orderId),
          row.createdAt,
          row.storeStars,
          row.deliveryStars,
          row.tags.join(" | "),
          row.note,
        ]);
    }),
};

const loyalty: CopySheet = {
  file: "loyalty.csv",
  about: "دفتر نقاط الولاء: ما كسبه كلّ زبون وما صرفه",
  header: [
    "order_number",
    "created_at",
    "customer_name",
    "customer_phone",
    "kind",
    "points",
    "value_iqd",
  ],
  rows: (reading) =>
    eachOrderPage(reading, async (ids, numberOf) => {
      const rows = await reading.db.loyaltyEntry.findMany({
        ...inPage(reading, ids),
        include: { customer: { select: { fullName: true, phone: true } } },
      });
      for (const row of rows)
        await reading.line([
          numberOf(row.orderId),
          row.createdAt,
          row.customer.fullName,
          row.customer.phone,
          row.kind,
          row.points,
          row.valueIqd,
        ]);
    }),
};

export const ORDER_SHEETS = [details, history, notes, shipments, returns, ratings, loyalty];
