/**
 * Ideas study م-4 — the bundle's saving, spread over its lines. The owner's decision of
 * 2026-12-14: in proportion to each product's price, with the rounding remainder on the last
 * line; a partial return then refunds the line's price after its share.
 *
 * Run: pnpm bundle:unit
 */
import assert from "node:assert/strict";
import { applyBundles } from "../src/services/bundles/allocation.ts";

const line = (id, variantId, quantity, unitPriceIqd) => ({ id, variantId, quantity, unitPriceIqd });
const bundle = (id, priceIqd, items) => ({ id, name: id, priceIqd, items });

// ── one bundle, in proportion, the remainder on the last line ────────────────────────────
{
  // 10,000 + 2 × 5,000 + 7,000 = 27,000; sold together for 20,000 → 7,000 off.
  const lines = [line("a", "A", 1, 10000), line("b", "B", 2, 5000), line("c", "C", 1, 7000)];
  const result = applyBundles(
    [
      bundle("trio", 20000, [
        { variantId: "A", quantity: 1 },
        { variantId: "B", quantity: 2 },
        { variantId: "C", quantity: 1 },
      ]),
    ],
    lines
  );
  assert.deepEqual(result.applied, [
    { bundleId: "trio", name: "trio", count: 1, discountIqd: 7000 },
  ]);
  // 7000 × 10000/27000 = 2592.59 → 2592; 7000 × 10000/27000 → 2592; the last takes 7000 − 5184.
  assert.equal(result.lineDiscounts.get("a"), 2592);
  assert.equal(result.lineDiscounts.get("b"), 2592);
  assert.equal(result.lineDiscounts.get("c"), 1816, "the rounding remainder sits on the last line");
  assert.equal(result.totalIqd, 7000);
}

// ── twice the units: twice the bundle; an extra unit stays at full price ─────────────────
{
  const lines = [line("a", "A", 5, 8000), line("b", "B", 2, 4000)];
  const result = applyBundles(
    [
      bundle("pair", 10000, [
        { variantId: "A", quantity: 2 },
        { variantId: "B", quantity: 1 },
      ]),
    ],
    lines
  );
  // per bundle: 16,000 + 4,000 = 20,000 → 10,000 off; A: 8,000, B: 2,000. Two bundles.
  assert.equal(result.applied[0].count, 2);
  assert.equal(result.lineDiscounts.get("a"), 16000);
  assert.equal(result.lineDiscounts.get("b"), 4000);
  assert.equal(result.totalIqd, 20000);
}

// ── ق-543: the option twice in the cart, with other add-ons: its units count together ────
{
  const lines = [line("a1", "A", 1, 8000), line("a2", "A", 2, 8000), line("b", "B", 1, 4000)];
  const items = [
    { variantId: "A", quantity: 3 },
    { variantId: "B", quantity: 1 },
  ];
  const result = applyBundles([bundle("four", 21000, items)], lines);
  // 28,000 → 7,000 off: A 6,000, a third of it on its one unit; B the rest.
  assert.deepEqual(Object.fromEntries(result.lineDiscounts), { a1: 2000, a2: 4000, b: 1000 });
}

// ── a missing item: no bundle, no discount ────────────────────────────────────────────────
{
  const result = applyBundles(
    [
      bundle("pair", 10000, [
        { variantId: "A", quantity: 1 },
        { variantId: "B", quantity: 1 },
      ]),
    ],
    [line("a", "A", 3, 8000)]
  );
  assert.deepEqual(result.applied, []);
  assert.equal(result.totalIqd, 0);
  assert.equal(result.lineDiscounts.size, 0);
}

// ── a bundle dearer than its parts (a deal lowered a price) saves nothing, applies nothing ──
{
  const result = applyBundles(
    [
      bundle("pair", 10000, [
        { variantId: "A", quantity: 1 },
        { variantId: "B", quantity: 1 },
      ]),
    ],
    [line("a", "A", 1, 4000), line("b", "B", 1, 5000)]
  );
  assert.deepEqual(result.applied, []);
}

// ── two bundles sharing a product: the bigger saving takes the units first ───────────────
{
  const lines = [line("a", "A", 1, 10000), line("b", "B", 1, 10000), line("c", "C", 1, 10000)];
  const result = applyBundles(
    [
      bundle("small", 19000, [
        { variantId: "A", quantity: 1 },
        { variantId: "B", quantity: 1 },
      ]),
      bundle("big", 15000, [
        { variantId: "A", quantity: 1 },
        { variantId: "C", quantity: 1 },
      ]),
    ],
    lines
  );
  assert.deepEqual(
    result.applied.map((entry) => [entry.bundleId, entry.count, entry.discountIqd]),
    [["big", 1, 5000]],
    "A goes to the bundle that saves more; the other cannot be completed without it"
  );
  assert.equal(result.lineDiscounts.get("b"), undefined);
}

// ── the remainder never pushes a line past its own price ─────────────────────────────────
{
  // 1,000,000 + 1,000,000 + 100 sold for 1: the last line's exact share is 99.99…, and two
  // floors before it could add up to two dinars on top of it.
  const lines = [line("a", "A", 1, 1000000), line("b", "B", 1, 1000000), line("c", "C", 1, 100)];
  const result = applyBundles(
    [
      bundle("odd", 1, [
        { variantId: "A", quantity: 1 },
        { variantId: "B", quantity: 1 },
        { variantId: "C", quantity: 1 },
      ]),
    ],
    lines
  );
  assert.equal(result.totalIqd, 2000099);
  for (const entry of lines)
    assert.ok(
      (result.lineDiscounts.get(entry.id) ?? 0) <= entry.quantity * entry.unitPriceIqd,
      `${entry.id}: its share stays within its price`
    );
  const sum = [...result.lineDiscounts.values()].reduce((total, value) => total + value, 0);
  assert.equal(sum, 2000099, "…and the shares still add up to the saving");
}

console.log(JSON.stringify({ suite: "bundle-allocation", status: "passed" }));
