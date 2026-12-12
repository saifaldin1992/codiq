/**
 * The orders CSV link carries every filter on screen (owner's decision, 2026-11-28): the
 * Baghdad days, «بحاجة لإجراء» as new + processing, the search and the tag. The old link kept
 * only the dates and one status.
 */
import assert from "node:assert/strict";

const { ordersExportHref } = await import("../../client/src/lib/order-export.ts");
const href = ordersExportHref(
  "/api/merchant/stores/s/orders",
  { from: "2026-11-01", to: "2026-11-30", status: "action-needed", q: " ORD-7 ", tag: "عاجل" },
  ["new", "processing"]
);
const params = new URL(href, "http://x").searchParams;
assert.equal(params.get("from"), "2026-10-31T21:00:00.000Z", "Baghdad's first day");
assert.equal(params.get("to"), "2026-11-30T20:59:59.999Z", "the whole last day");
assert.equal(params.get("status"), "new,processing");
assert.equal(params.get("q"), "ORD-7");
assert.equal(params.get("tag"), "عاجل");
const plain = ordersExportHref("/b", { from: "", to: "", status: "", q: "  ", tag: "" }, [
  "new",
  "processing",
]);
assert.equal(plain, "/b/export.csv?", "no filter, no parameter");

// ع-2: the finer filters ride the CSV link too, and the tab counts ask with everything on screen
// except the status (the tabs are what choose it).
const board = {
  governorate: "Basra",
  paymentMethod: "cod",
  paymentStatus: "",
  channel: "market",
  courier: "Aramex",
  productId: "",
  variantId: "",
};
const finer = new URL(
  ordersExportHref("/b", { from: "", to: "", status: "completed", q: "", tag: "", board }, [
    "new",
    "processing",
  ]),
  "http://x"
).searchParams;
assert.equal(finer.get("governorate"), "Basra");
assert.equal(finer.get("paymentMethod"), "cod");
assert.equal(finer.get("channel"), "market");
assert.equal(finer.get("courier"), "Aramex");
assert.equal(finer.has("paymentStatus"), false, "an empty choice is no parameter");
const { countsQuery } = await import("../../client/src/lib/order-board.ts");
const counts = new URLSearchParams(
  countsQuery({ q: " ORD-7 ", from: "2026-11-01", to: "", tag: "عاجل", board })
);
assert.equal(counts.has("status"), false, "the counts never narrow by status");
assert.equal(counts.get("q"), "ORD-7");
assert.equal(counts.get("from"), "2026-10-31T21:00:00.000Z");
assert.equal(counts.get("tag"), "عاجل");
assert.equal(counts.get("governorate"), "Basra");
console.log(JSON.stringify({ suite: "order-export", status: "passed" }));
