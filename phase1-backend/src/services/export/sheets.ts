/**
 * Ideas study ح-6 — the three sheets the store could not take with it before: its customers,
 * its finance ledger and its reviews. Products and orders already had their CSV (20B-3, B-29);
 * these follow the same rules — a BOM so Excel reads Arabic, snake_case headers, the formula
 * guard on every cell a customer could have typed, and a keyset walk so a large store is read
 * page by page, oldest first. Each sheet pages on its own (store_id, created_at, id) index.
 */
import { dbForStore } from "../../db/tenant-router.js";
import { CSV_UTF8_BOM, csvGuardedLine, csvLine, type RowWriter } from "../csv.js";
import { keysetWhere } from "../list-page.js";

type Row = { id: string; createdAt: Date };
type Cursor = { value: string; id: string } | undefined;
const PAGE = 500;

/** Reads a store's rows a page at a time, handing each page to `emit`. */
async function walk<T extends Row>(
  read: (cursor: Cursor) => Promise<T[]>,
  emit: (page: T[]) => Promise<void>
) {
  let cursor: Cursor;
  for (;;) {
    const page = await read(cursor);
    if (!page.length) return;
    await emit(page);
    if (page.length < PAGE) return;
    const last = page[page.length - 1]!;
    cursor = { value: last.createdAt.toISOString(), id: last.id };
  }
}

const CUSTOMER_HEADER = [
  "full_name",
  "phone",
  "email",
  "guest",
  "active",
  "created_at",
  "orders",
  "completed_orders_total_iqd",
];
const LEDGER_HEADER = [
  "created_at",
  "order_number",
  "entry_type",
  "subtotal_iqd",
  "delivery_fee_iqd",
  "loyalty_discount_iqd",
  "platform_discount_iqd",
  "received_by_merchant_iqd",
  "commission_iqd",
  "commission_bps",
  "plan_code",
  "note",
];
// Live reviews only: a review its author withdrew is theirs again, not the store's to keep.
const REVIEW_HEADER = [
  "created_at",
  "product_name",
  "customer_name",
  "rating",
  "body",
  "hidden",
  "hidden_reason",
];

type Db = Awaited<ReturnType<typeof dbForStore>>;

/** Order count and completed-order total for one page of customers. */
async function customerTotals(db: Db, storeId: string, ids: string[]) {
  const [all, completed] = await Promise.all([
    db.storeOrder.groupBy({
      by: ["customerId"],
      where: { storeId, customerId: { in: ids } },
      _count: { _all: true },
    }),
    db.storeOrder.groupBy({
      by: ["customerId"],
      where: { storeId, customerId: { in: ids }, status: "completed" },
      _sum: { totalIqd: true },
    }),
  ]);
  return {
    count: new Map(all.map((row) => [row.customerId, row._count._all])),
    spent: new Map(completed.map((row) => [row.customerId, row._sum.totalIqd ?? 0])),
  };
}

export async function exportCustomersCsv(storeId: string, write: RowWriter) {
  const db = await dbForStore(storeId);
  await write(CSV_UTF8_BOM + csvLine(CUSTOMER_HEADER));
  const select = {
    id: true,
    createdAt: true,
    fullName: true,
    phone: true,
    email: true,
    isGuest: true,
    isActive: true,
  } as const;
  await walk(
    (cursor) =>
      db.customer.findMany({
        where: { storeId, ...keysetWhere("createdAt", "desc", cursor) },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: PAGE,
        select,
      }),
    async (page) => {
      const { count, spent } = await customerTotals(
        db,
        storeId,
        page.map((row) => row.id)
      );
      for (const row of page)
        await write(
          csvGuardedLine([
            row.fullName,
            row.phone,
            row.email,
            row.isGuest,
            row.isActive,
            row.createdAt.toISOString(),
            count.get(row.id) ?? 0,
            spent.get(row.id) ?? 0,
          ])
        );
    }
  );
}

export async function exportLedgerCsv(storeId: string, write: RowWriter) {
  const db = await dbForStore(storeId);
  await write(CSV_UTF8_BOM + csvLine(LEDGER_HEADER));
  await walk(
    (cursor) =>
      db.ledgerEntry.findMany({
        where: { storeId, ...keysetWhere("createdAt", "asc", cursor) },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: PAGE,
        include: { order: { select: { orderNumber: true } } },
      }),
    async (page) => {
      for (const row of page)
        await write(
          csvGuardedLine([
            row.createdAt.toISOString(),
            row.order.orderNumber,
            row.entryType,
            row.subtotalIqd,
            row.deliveryFeeIqd,
            row.loyaltyDiscountIqd ?? 0,
            row.platformDiscountIqd,
            row.receivedByMerchantIqd,
            row.commissionIqd,
            row.commissionBps,
            row.planCode,
            row.note,
          ])
        );
    }
  );
}

export async function exportReviewsCsv(storeId: string, write: RowWriter) {
  const db = await dbForStore(storeId);
  await write(CSV_UTF8_BOM + csvLine(REVIEW_HEADER));
  await walk(
    (cursor) =>
      db.productReview.findMany({
        where: { storeId, withdrawnAt: null, ...keysetWhere("createdAt", "desc", cursor) },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: PAGE,
        include: {
          product: { select: { name: true } },
          customer: { select: { fullName: true } },
        },
      }),
    async (page) => {
      for (const row of page)
        await write(
          csvGuardedLine([
            row.createdAt.toISOString(),
            row.product.name,
            row.customer.fullName,
            row.rating,
            row.body,
            row.hiddenAt !== null,
            row.hiddenReason,
          ])
        );
    }
  );
}
