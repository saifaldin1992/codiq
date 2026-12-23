/**
 * ق-472 — the orders list reads its newest page again on its own. What that page covers is taken
 * from it; older rows the merchant already opened stay under it, unless a gap came between them.
 */
type Row = { id: string; createdAt: string; status: string };
type Page<T> = { orders: T[]; nextCursor: string | null };

const before = (row: Row, last: Row) =>
  row.createdAt === last.createdAt ? row.id < last.id : row.createdAt < last.createdAt;

/** `fromPage`: nothing older is kept, so the next page starts where this one ends. */
export function withNewest<T extends Row>(shown: T[], page: Page<T>) {
  const last = page.orders[page.orders.length - 1];
  const known = new Set(shown.map((row) => row.id));
  const joined = page.orders.some((row) => known.has(row.id));
  const older =
    page.nextCursor && last && joined ? shown.filter((row) => before(row, last)) : ([] as T[]);
  const orders = [...page.orders, ...older];
  // The same rows are the same list: what counts on it (the tabs' numbers) does not ask again.
  const same = JSON.stringify(orders) === JSON.stringify(shown);
  return { orders: same ? shown : orders, fromPage: older.length === 0 };
}

/** The new orders the page brought: above everything on screen, not a colleague's old row. */
export function arrivals(shown: Row[], page: Page<Row>): string[] {
  const top = shown[0];
  const known = new Set(shown.map((row) => row.id));
  return page.orders
    .filter((row) => row.status === "new" && !known.has(row.id) && (!top || before(top, row)))
    .map((row) => row.id);
}
