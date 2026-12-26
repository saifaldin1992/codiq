/** ق-522, ق-523 — what the counter keeps beside its orders: pieces returned, and days closed. */
import { type CopySheet, eachOrderPage, eachPage } from "./sheet-walk.js";

const returned: CopySheet = {
  file: "till_returns.csv",
  about: "ما أُرجع من بيع المحل قطعةً قطعة، والمبلغ الذي أُعيد للزبون في كلّ مرّة",
  header: ["order_number", "created_at", "return", "refund_iqd", "reason", "item", "sku"].concat([
    "quantity",
    "damaged",
    "by",
  ]),
  rows: (reading) =>
    eachOrderPage(reading, async (ids, numberOf) => {
      const rows = await reading.db.posReturn.findMany({
        where: { storeId: reading.storeId, orderId: { in: ids } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: {
          lines: { include: { orderItem: { select: { productName: true, sku: true } } } },
        },
      });
      for (const { lines, ...row } of rows)
        for (const { orderItem, quantity, damaged } of lines)
          await reading.line([
            ...[numberOf(row.orderId), row.createdAt, row.id, row.refundIqd, row.reason],
            ...[orderItem.productName, orderItem.sku, quantity, damaged, row.actorKind],
          ]);
    }),
};

const MONEY = ["opening", "sales", "refunds", "taken", "counted"] as const;
const PAGE = 500;
const days: CopySheet = {
  file: "till_days.csv",
  about: "إغلاق كلّ يوم على كلّ جهاز كاشير: ما كان في الصندوق وما عُدّ وسبب الفرق",
  header: ["device", "opened_at", "closed_at", ...MONEY.map((name) => `${name}_iqd`)].concat([
    "sales_count",
    "returns_count",
    "pieces_sold",
    "pieces_short",
    "pieces_back",
    "reason",
    "by",
  ]),
  rows: ({ db, storeId, line }) =>
    eachPage(
      PAGE,
      (after) =>
        db.posDayClose.findMany({
          where: { storeId, ...(after ? { id: { gt: after } } : {}) },
          orderBy: { id: "asc" },
          take: PAGE,
          include: { device: { select: { label: true } } },
        }),
      (row) => row.id,
      async (page) => {
        for (const row of page)
          await line([
            ...[row.device.label, row.openedAt, row.closedAt],
            ...MONEY.map((name) => Number(row[`${name}Iqd`])),
            ...[row.salesCount, row.returnsCount, row.piecesSold, row.piecesShort, row.piecesBack],
            ...[row.reason, row.actorKind],
          ]);
      }
    ),
};

export const TILL_SHEETS: CopySheet[] = [returned, days];
