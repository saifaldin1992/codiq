/**
 * ق-365 — the return reasons are written once (shared/orders/return-reasons.ts), and the database
 * CHECK on order_status_events.reason_code names the same codes. A code in one and not the other
 * is either a menu entry the database refuses or a stored reason no screen can name.
 *
 *   1. The CHECK's codes are exactly the shared list plus `return_request`.
 *   2. Every reason belongs to a stage, and each stage offers «سبب آخر».
 *   3. Only the customer's doing counts against him: a damaged item, a late courier or «سبب
 *      آخر» is never in the fault lists.
 *
 * Run: pnpm return-reasons:unit
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CUSTOMER_FAULT_REASONS,
  RETURN_REASON_CODES,
  RETURN_REQUEST_REASON,
  returnReasonsFrom,
} from "../../shared/orders/return-reasons.ts";

const sql = readFileSync(
  new URL("../../prisma/migrations/20261231990000_return_reasons/migration.sql", import.meta.url),
  "utf8"
);
const listed = sql.slice(sql.indexOf('"reason_code" IN ('));
const inCheck = Array.from(
  listed.slice(0, listed.indexOf(")")).matchAll(/'([a-z_]+)'/g),
  (m) => m[1]
);
assert.deepEqual(
  [...inCheck].sort(),
  [...RETURN_REASON_CODES, RETURN_REQUEST_REASON].sort(),
  "the CHECK and the shared list"
);

const door = returnReasonsFrom("out_for_delivery");
const after = returnReasonsFrom("completed");
assert.ok(door.includes("refused_at_door") && !door.includes("changed_mind"));
assert.ok(after.includes("changed_mind") && !after.includes("refused_at_door"));
assert.ok(door.includes("other") && after.includes("other"));
assert.equal(
  new Set([...door, ...after]).size,
  RETURN_REASON_CODES.length,
  "every reason has a stage"
);

const fault = [...CUSTOMER_FAULT_REASONS.door, ...CUSTOMER_FAULT_REASONS.after];
for (const neutral of [
  "other",
  "defective",
  "late_delivery",
  "damaged_in_transit",
  "courier_issue",
])
  assert.ok(!fault.includes(neutral), `${neutral} never counts against the customer`);
assert.ok(!fault.includes(RETURN_REQUEST_REASON));
console.log("return-reasons:unit ok");
