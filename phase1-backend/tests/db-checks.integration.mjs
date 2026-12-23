/**
 * Review batch 11 — the money and state columns refuse what the code never writes.
 *
 * A ledger line holds magnitudes (its type says which way the money goes, and the table is
 * append-only, so a wrong line stays); an instalment fee is added to a price; an order's
 * payment status is one of six words. Each had no CHECK. This test writes the forbidden value inside a
 * transaction that is rolled back, and expects the database to refuse it — then asks the data
 * that no existing row breaks a check (they are NOT VALID, so old rows are never re-read).
 */
import assert from "node:assert/strict";
import { assertSafeTestDatabaseUrl } from "./helpers/test-database-guard.ts";

assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");

const ROLLBACK = new Error("rollback");
// Rows of its own, so the test never depends on what other suites left: a merchant with a store
// and an order — written and rolled back with each probe.
const tag = `dbchecks${Date.now()}`;
const [merchant, store, order, owner, other, theirs] = ["a1", "b1", "c1", "d1", "a2", "e2"].map(
  (end) => `00000000-0000-4000-8000-0000000001${end}`
);
const SETUP = [
  `INSERT INTO merchants (id, email, password_hash, business_name)
     VALUES ('${merchant}', '${tag}@example.test', 'x', 'probe')`,
  `INSERT INTO stores (id, merchant_id, name, slug, default_subdomain)
     VALUES ('${store}', '${merchant}', 'a', '${tag}', '${tag}')`,
  `INSERT INTO store_orders (id, store_id, order_number, status, customer_name, total_iqd)
     VALUES ('${order}', '${store}', '${tag}', 'new', 'probe', 0)`,
  `INSERT INTO platform_owners (id, email, password_hash, display_name)
     VALUES ('${owner}', '${tag}-owner@example.test', 'x', 'probe')`,
  `INSERT INTO merchants (id, email, password_hash, business_name)
     VALUES ('${other}', '${tag}-other@example.test', 'x', 'probe')`,
  `INSERT INTO merchant_subscriptions (id, merchant_id, plan_id)
     SELECT '${theirs}', '${other}', id FROM plans ORDER BY sort_order LIMIT 1`,
];

/** Runs `sql` after SETUP in a rolled-back transaction: the database's refusal, or null. */
async function refusal(sql) {
  try {
    await prisma.$transaction(async (tx) => {
      for (const step of SETUP) await tx.$executeRawUnsafe(step);
      assert.ok((await tx.$executeRawUnsafe(sql)) >= 1, `a row to write: ${sql}`);
      throw ROLLBACK;
    });
  } catch (error) {
    if (error === ROLLBACK) return null;
    return String(error.message);
  }
  return null;
}

const ledgerLine = (amounts) => `INSERT INTO ledger_entries (store_id, order_id, entry_type,
    subtotal_iqd, delivery_fee_iqd, commission_iqd, commission_bps, plan_code)
  VALUES ('${store}', '${order}', 'order_completed', ${amounts}, 0, 'probe')`;

const cases = [
  ["a ledger line with a negative subtotal", ledgerLine("-1000, 0, 0"), "ledger_entries_amounts"],
  ["a ledger line with a negative delivery fee", ledgerLine("0, -1, 0"), "ledger_entries_amounts"],
  [
    "a ledger line with a negative commission",
    ledgerLine("1000, 0, -50"),
    "ledger_entries_amounts",
  ],
  [
    "an order whose payment status is a word the code never writes",
    `UPDATE store_orders SET payment_status = 'pending' WHERE id = '${order}'`,
    "store_orders_payment_status_known",
  ],
];
// Review batch 12: a second reversal of one order (it would subtract the money twice).
cases.push([
  "a second reversal of one order",
  `INSERT INTO ledger_entries (store_id, order_id, entry_type, subtotal_iqd, delivery_fee_iqd,
       commission_iqd, commission_bps, plan_code)
     SELECT '${store}', '${order}', kind, 1000, 0, 50, 500, 'probe'
       FROM unnest(ARRAY['order_completed', 'order_returned', 'manual_adjustment']) kind`,
  "23505", // a unique index names its key, not itself; the catalog check below names it
]);
// ق-401: an order's money adds up, and an order completes once.
cases.push(
  [
    "an order whose total is not its parts",
    `UPDATE store_orders SET subtotal_iqd = 50000, delivery_fee_iqd = 5000, discount_iqd = 3000,
        total_iqd = 52001 WHERE id = '${order}'`,
    "store_orders_total_is_its_parts",
  ],
  [
    "a line whose total is not its price times its quantity",
    `INSERT INTO order_items (order_id, sku, product_name, quantity, unit_price_iqd, line_total_iqd)
       VALUES ('${order}', 'probe', 'probe', 3, 1000, 2999)`,
    "order_items_line_total_is_price_times_quantity",
  ],
  [
    "a second completion of one order",
    `INSERT INTO ledger_entries (store_id, order_id, entry_type, subtotal_iqd, delivery_fee_iqd,
         commission_iqd, commission_bps, plan_code)
       SELECT '${store}', '${order}', 'order_completed', 1000, 0, 50, 500, 'probe'
         FROM generate_series(1, 2)`,
    "23505",
  ]
);
// ق-460: a customer has a name and a birthday that has come; a payment is on its own merchant's
// subscription.
const customer = (name, born) => `INSERT INTO customers (store_id, full_name, birth_date, is_guest)
  VALUES ('${store}', ${name}, ${born}, true)`;
const payment = (payer) => `INSERT INTO subscription_payments (subscription_id, merchant_id,
    amount_iqd, months, paid_through_after, recorded_by_label)
  VALUES ('${theirs}', '${payer}', 25000, 1, now() + interval '1 month', 'probe')`;
cases.push(
  ["a customer without a name", customer("''", "NULL"), "customers_has_a_name"],
  ["a customer named in spaces", customer("E' \\t '", "NULL"), "customers_has_a_name"],
  [
    "a customer born in a year to come",
    customer("'probe'", "DATE '2090-01-01'"),
    "customers_birth_date_plausible",
  ],
  [
    "a payment on another merchant's subscription",
    payment(merchant),
    "subscription_payments_subscription_fkey",
  ]
);
// ق-401: what the code does write is taken — returned points can outweigh the period's new ones,
// and a period's sums pass what one order may hold (2.1 billion).
const settlement = (loyalty, subtotal) => `INSERT INTO settlements (merchant_id, platform_owner_id,
    period_from, period_to, orders_count, delivery_fee_iqd, commission_iqd, loyalty_discount_iqd,
    subtotal_iqd)
  VALUES ('${merchant}', '${owner}', now() - interval '1 day', now(), 0, 0, 0,
    ${loyalty}, ${subtotal})`;
const allowed = [
  ["a settlement whose returned points outweigh the new ones", settlement(-500, 0)],
  ["a settlement above what one order may hold", settlement(0, 3_000_000_000)],
  ["a customer born today", customer("'probe'", "CURRENT_DATE")],
  ["a customer who gave no birthday", customer("'probe'", "NULL")],
  ["a payment on the merchant's own subscription", payment(other)],
];

// An instalment payment needs a whole checkout to exist; where one does, it is tried too — the
// catalog check below holds the constraint either way.
const [{ payments }] = await prisma.$queryRaw`
  SELECT count(*)::int AS payments FROM market_payments`;
if (payments > 0)
  cases.push([
    "an instalment plan with a negative fee",
    `UPDATE market_payments SET fee_iqd = -1 WHERE id = (SELECT id FROM market_payments LIMIT 1)`,
    "market_payments_fee_nonnegative",
  ]);

const taken = [];
for (const [what, sql, constraint] of cases) {
  const refused = await refusal(sql);
  if (!refused?.includes(constraint)) taken.push(`${what} — ${refused ?? "accepted"}`);
}
assert.deepEqual(taken, [], `Written although the code never writes it:\n  ${taken.join("\n  ")}`);
const turnedAway = [];
for (const [what, sql] of allowed) {
  const refused = await refusal(sql);
  if (refused) turnedAway.push(`${what} — ${refused}`);
}
assert.deepEqual(turnedAway, [], `Refused although it is right:\n  ${turnedAway.join("\n  ")}`);

// The catalog: the checks exist, whatever rows this database happens to hold.
const CHECKS = [
  "ledger_entries_amounts_nonnegative",
  "market_payments_fee_nonnegative",
  "order_items_line_total_is_price_times_quantity",
  "store_orders_payment_status_known",
  "store_orders_total_is_its_parts",
];
const present = await prisma.$queryRaw`
  SELECT conname::text AS name FROM pg_constraint WHERE contype = 'c' AND conname = ANY(${CHECKS})`;
assert.deepEqual(present.map((row) => row.name).sort(), [...CHECKS].sort(), "the checks exist");
const [{ unique }] = await prisma.$queryRaw`
  SELECT count(*)::int AS unique FROM pg_indexes
   WHERE indexname IN ('ledger_entries_one_reversal_per_order',
                       'ledger_entries_one_completion_per_order')
     AND indexdef LIKE 'CREATE UNIQUE%'`;
assert.equal(unique, 2, "one completion and one reversal per order: the unique indexes exist");

// The data: no existing row breaks one (the checks are NOT VALID).
const [broken] = await prisma.$queryRaw`
  SELECT
    (SELECT count(*) FROM ledger_entries
      WHERE subtotal_iqd < 0 OR delivery_fee_iqd < 0 OR commission_iqd < 0)::int AS ledger,
    (SELECT count(*) FROM market_payments WHERE fee_iqd < 0)::int AS fees,
    (SELECT count(*) FROM store_orders
      WHERE payment_status NOT IN ('unpaid', 'awaiting_transfer', 'awaiting_payment', 'instalments',
                                 'paid', 'refunded', 'partially_paid'))::int AS orders,
    (SELECT count(*) FROM (SELECT order_id FROM ledger_entries
                            WHERE entry_type IN ('order_returned', 'manual_adjustment')
                            GROUP BY order_id HAVING count(*) > 1) twice)::int AS "reversedTwice"`;
assert.deepEqual(
  broken,
  { ledger: 0, fees: 0, orders: 0, reversedTwice: 0 },
  "no row breaks a check, and no order was reversed twice"
);

console.log(
  JSON.stringify({ suite: "db-checks", status: "passed", tried: cases.length + allowed.length })
);
await prisma.$disconnect();
