/**
 * Review batch 12 — the ledger's three rules, held by values that do not repeat the code.
 *
 * Breaking each rule on purpose left every suite green: the commission rounded down instead of
 * to the nearest dinar (every test used a subtotal whose commission is a whole number, and two
 * recomputed it with the same `Math.round` they were meant to check), the return window doubled
 * (the one test of it goes through the returns service, which checks the window first), and a
 * second automatic reversal of one order written (nothing ever asked twice).
 *
 * The values here are written out by hand. `recordOrderReturn` gets a stand-in transaction: the
 * rules are its own, whatever the database holds.
 */
import assert from "node:assert/strict";

process.env.DATABASE_URL ??= "postgresql://unused@localhost:5432/unused"; // never connected
const { commissionFor, recordOrderReturn, RETURN_REVERSAL_WINDOW_DAYS } = await import(
  "../src/services/finance/ledger.ts"
);

// 1. commission: to the nearest dinar, half up
assert.equal(commissionFor(12_350, 500), 618, "617.5 → 618, not 617");
assert.equal(commissionFor(12_340, 500), 617, "617.0");
assert.equal(commissionFor(12_345, 500), 617, "617.25 → 617, not 618");
assert.equal(commissionFor(150, 333), 5, "4.995 → 5");
assert.equal(commissionFor(100, 1), 0, "0.01 → 0");
assert.equal(commissionFor(0, 1000), 0);
assert.equal(commissionFor(40_000, 0), 0, "a zero-commission plan");

// 2 and 3. the automatic reversal: inside the window only, and once
const DAY = 24 * 60 * 60 * 1000;
const completedAt = new Date(Date.now() - 365 * DAY); // any instant: the stand-in has no clock
function ledger({ reversed = false, reversedKind = "order_returned" } = {}) {
  const written = [];
  const tx = {
    ledgerEntry: {
      findFirst: async ({ where }) => {
        if (where.entryType === "order_completed")
          return {
            storeId: "s",
            orderId: "o",
            createdAt: completedAt,
            subtotalIqd: 20_000,
            deliveryFeeIqd: 3_000,
            loyaltyDiscountIqd: 0,
            platformDiscountIqd: 0,
            commissionIqd: 600,
            commissionBps: 300,
            planCode: "free",
          };
        const kinds = where.entryType?.in ?? [where.entryType];
        return reversed && kinds.includes(reversedKind) ? { id: "earlier-reversal" } : null;
      },
      create: async ({ data }) => written.push(data),
    },
    // A ledger write stamps itself from the database clock under its merchant's lock (f5ffcab):
    // the stand-in answers with the merchant, a lock that never waits, and the current time.
    store: { findUnique: async () => ({ merchantId: "m" }) },
    $executeRaw: async () => 1,
    $queryRaw: async () => [{ now: new Date() }],
  };
  return { tx, written };
}
const after = (days) => new Date(completedAt.valueOf() + days * DAY);
assert.equal(RETURN_REVERSAL_WINDOW_DAYS, 15, "ADR-006: fifteen days");

for (const [days, expected] of [
  [1, "reversed"],
  [14.9, "reversed"],
  [15, "reversed"],
  [15.1, "outside_window"],
  [16, "outside_window"],
  [30, "outside_window"],
]) {
  const { tx, written } = ledger();
  const outcome = await recordOrderReturn(tx, { storeId: "s", orderId: "o", now: after(days) });
  assert.equal(outcome, expected, `a return ${days} days after completion`);
  assert.equal(written.length, expected === "reversed" ? 1 : 0, `${days} days: lines written`);
}

{
  const { tx, written } = ledger({ reversed: true });
  const outcome = await recordOrderReturn(tx, { storeId: "s", orderId: "o", now: after(1) });
  assert.equal(outcome, "reversed", "an order already reversed reports so");
  assert.deepEqual(written, [], "…and is not reversed a second time");
}

{
  const { tx, written } = ledger();
  await recordOrderReturn(tx, { storeId: "s", orderId: "o", now: after(2) });
  assert.deepEqual(
    [written[0].entryType, written[0].subtotalIqd, written[0].commissionIqd],
    ["order_returned", 20_000, 600],
    "the reversal copies the completion's magnitudes; its type says which way"
  );
}

{
  // Review of batches 11-13: an order the owner reversed by hand is not reversed again.
  const { tx, written } = ledger({ reversed: true, reversedKind: "manual_adjustment" });
  const outcome = await recordOrderReturn(tx, { storeId: "s", orderId: "o", now: after(1) });
  assert.equal(outcome, "reversed", "a manual reversal counts as the reversal");
  assert.deepEqual(written, [], "…so no automatic one is written beside it");
}

// The database's own refusal of a second reversal reads as one, not as «an account exists».
const { Prisma } = await import("@prisma/client");
const { classifyError } = await import("../src/http/errors.ts");
const twice = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
  code: "P2002",
  clientVersion: "test",
  meta: { modelName: "LedgerEntry", target: ["order_id"] },
});
const answered = classifyError(twice, { path: "/api/platform/finance/adjustments" });
assert.equal(answered.status, 409);
assert.equal(answered.error.code, "ALREADY_REVERSED");

console.log(JSON.stringify({ suite: "ledger-rules", status: "passed" }));
