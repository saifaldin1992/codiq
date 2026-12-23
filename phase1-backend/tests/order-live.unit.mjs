/**
 * ق-472 — the newest page over the rows on screen (client/src/lib/order-live.ts): new orders come
 * on top, a moved order leaves, pages already opened stay, and no order is skipped between them.
 *
 * Run: pnpm order:live
 */
import assert from "node:assert/strict";

const { arrivals, withNewest } = await import("../../client/src/lib/order-live.ts");
const { ordersPageHref } = await import("../../client/src/lib/order-export.ts");
const { unfiltered } = await import("../../client/src/lib/order-board.ts");

/** Order N, placed at minute N; the list runs from the newest down. */
const row = (n, status = "new") => ({
  id: `id-${String(n).padStart(3, "0")}`,
  createdAt: new Date(n * 60_000).toISOString(),
  status,
});
const down = (from, to) => Array.from({ length: from - to + 1 }, (_, i) => row(from - i));
const numbers = (orders) => orders.map((order) => Number(order.id.slice(3)));

// One came: it is on top, the page opened before stays, and «تحميل المزيد» goes on from there.
{
  const shown = down(30, 11); // two pages of ten
  const page = { orders: down(31, 22), nextCursor: "c" };
  const next = withNewest(shown, page);
  assert.deepEqual(numbers(next.orders), numbers(down(31, 11)));
  assert.equal(next.fromPage, false, "the cursor on screen still says where the next page starts");
  assert.deepEqual(arrivals(shown, page), ["id-031"]);
}
// More came than a page holds: the older rows would hide a gap, so the list starts again.
{
  const page = { orders: down(60, 51), nextCursor: "c" };
  const next = withNewest(down(30, 11), page);
  assert.deepEqual(numbers(next.orders), numbers(down(60, 51)));
  assert.equal(next.fromPage, true);
}
// An order left this view (a colleague moved it): it goes, whatever page it was on the edge of.
{
  const page = { orders: down(30, 26).concat(down(24, 20)), nextCursor: "c" };
  const next = withNewest(down(30, 11), page);
  assert.equal(numbers(next.orders).includes(25), false);
  assert.deepEqual(numbers(next.orders).slice(-1), [11]);
  assert.deepEqual(arrivals(down(30, 11), page), [], "nothing new arrived");
}
// The whole list fits one page: what it does not hold is gone. Nothing changed: the same list.
{
  const shown = down(5, 1);
  assert.deepEqual(withNewest(shown, { orders: [], nextCursor: null }).orders, []);
  assert.equal(withNewest(shown, { orders: down(5, 1), nextCursor: null }).orders, shown);
}
// Same instant: the id decides, as the server's own order does.
{
  const twins = [
    { ...row(9), id: "b" },
    { ...row(9), id: "a" },
  ];
  const page = { orders: [{ ...row(9), id: "c" }, twins[0]], nextCursor: "c" };
  assert.deepEqual(
    withNewest(twins, page).orders.map((one) => one.id),
    ["c", "b", "a"]
  );
}
// Only an order still new, above the top, has arrived; an empty list takes every new one.
{
  const page = { orders: [row(8, "completed"), row(7), row(3)], nextCursor: null };
  assert.deepEqual(arrivals([row(5)], page), ["id-007"]);
  assert.deepEqual(arrivals([], page), ["id-007", "id-003"]);
}
// «بحاجة لإجراء» is one list with one cursor, and the platform's own two filters travel too.
{
  const applied = { ...unfiltered("action-needed"), storeSlug: " zain ", q: " 1024 " };
  const href = ordersPageHref("/x", applied, ["new", "processing"], { limit: 25, cursor: "k" });
  const query = Object.fromEntries(new URL(href, "http://h").searchParams);
  assert.deepEqual(query, {
    status: "new,processing",
    q: "1024",
    storeSlug: "zain",
    limit: "25",
    cursor: "k",
  });
}
console.log(JSON.stringify({ suite: "order-live", status: "passed" }));
