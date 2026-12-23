/**
 * ق-429 — what one sheet of the store's full copy is, and the ways its rows are read: a page at a
 * time, always inside one store, so a large store is never held whole.
 */
import type { Prisma } from "@prisma/client";
import { dbForStore } from "../../db/tenant-router.js";
import { CSV_UTF8_BOM, csvGuardedLine, csvLine, type RowWriter } from "../csv.js";
import { keysetWhere } from "../list-page.js";
import { LIVE } from "../soft-delete/constants.js";

type Cell = string | number | boolean | Date | null | undefined;
type Line = (cells: Cell[]) => Promise<void>;
type Db = Awaited<ReturnType<typeof dbForStore>>;
export type Reading = { db: Db; storeId: string; line: Line };

/** One CSV of the copy: its name, what the read-me says it is, its header and its rows. */
export type CopySheet = {
  file: string;
  about: string;
  header: string[];
  rows: (reading: Reading) => Promise<void>;
};

const text = (cell: Cell) => (cell instanceof Date ? cell.toISOString() : (cell ?? ""));

/** Every cell passes the formula guard: any of them may be words a customer typed. */
export async function writeSheet(sheet: CopySheet, storeId: string, write: RowWriter) {
  await write(CSV_UTF8_BOM + csvLine(sheet.header));
  await sheet.rows({
    db: await dbForStore(storeId),
    storeId,
    line: async (cells) => write(csvGuardedLine(cells.map(text))),
  });
}

/** Reads pages by a unique column, smallest first, until one comes back short. */
export async function eachPage<T>(
  size: number,
  read: (after: string | undefined) => Promise<T[]>,
  key: (row: T) => string,
  emit: (page: T[]) => Promise<void>
) {
  let after: string | undefined;
  for (;;) {
    const page = await read(after);
    if (page.length) await emit(page);
    if (page.length < size) return;
    after = key(page[page.length - 1]!);
  }
}

const PRODUCTS = 200;
type ProductPage = { where: Prisma.ProductWhereInput; orderBy: { id: "asc" }; take: number };
/** The store's live products: `read` adds what the sheet selects to the page it is handed. */
export function eachProduct<T extends { id: string }>(
  storeId: string,
  read: (page: ProductPage) => Promise<T[]>,
  emit: (product: T) => Promise<void>
) {
  return eachPage(
    PRODUCTS,
    (after) =>
      read({
        where: { storeId, ...LIVE, ...(after ? { id: { gt: after } } : {}) },
        orderBy: { id: "asc" },
        take: PRODUCTS,
      }),
    (row) => row.id,
    async (page) => {
      for (const product of page) await emit(product);
    }
  );
}

type Cursor = { value: string; id: string } | undefined;
/** Reads pages by when each row was made, newest first, until one comes back short. */
export async function newestFirst<T extends { id: string; createdAt: Date }>(
  size: number,
  read: (cursor: Cursor) => Promise<T[]>,
  emit: (page: T[]) => Promise<void>
) {
  let cursor: Cursor;
  for (;;) {
    const page = await read(cursor);
    if (page.length) await emit(page);
    if (page.length < size) return;
    const last = page[page.length - 1]!;
    cursor = { value: last.createdAt.toISOString(), id: last.id };
  }
}

const ORDERS = 500;
/** The store's orders a page at a time, newest first; the sheet reads their rows by order id. */
export function eachOrderPage(
  { db, storeId }: Reading,
  emit: (ids: string[], numberOf: (orderId: string) => string) => Promise<void>
) {
  return newestFirst(
    ORDERS,
    (cursor) =>
      db.storeOrder.findMany({
        where: { storeId, ...keysetWhere("createdAt", "desc", cursor) },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: ORDERS,
        select: { id: true, orderNumber: true, createdAt: true },
      }),
    (page) => {
      const numbers = new Map(page.map((order) => [order.id, order.orderNumber]));
      return emit(Array.from(numbers.keys()), (orderId) => numbers.get(orderId) ?? "");
    }
  );
}

const CUSTOMERS = 500;
/** The store's customers a page at a time, newest first; the sheet reads their rows by id. */
export function eachCustomerPage(
  { db, storeId }: Reading,
  emit: (ids: string[], who: (customerId: string) => [string, string]) => Promise<void>
) {
  return newestFirst(
    CUSTOMERS,
    (cursor) =>
      db.customer.findMany({
        where: { storeId, ...keysetWhere("createdAt", "desc", cursor) },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: CUSTOMERS,
        select: { id: true, fullName: true, phone: true, createdAt: true },
      }),
    (page) => {
      const names = new Map(page.map((row) => [row.id, [row.fullName, row.phone ?? ""] as const]));
      return emit(Array.from(names.keys()), (id) => [...(names.get(id) ?? ["", ""])]);
    }
  );
}
