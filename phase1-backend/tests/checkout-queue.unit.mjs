/**
 * ق-580 — who waits for whom at checkout (checkout-queue.ts), with no database.
 *
 *   1. Different stores sell at the same moment, up to the places there are.
 *   2. One store's checkouts go one after another.
 *   3. A checkout that lost a race runs again ALONE: after those running, before those waiting.
 *   4. One whose turn comes after twenty seconds is told the shop is busy, and nothing runs: the
 *      browser gives up at thirty, and an order must not be placed for a shopper who left.
 *   5. A turn held for the guest's details is the checkout's own; a refusal frees its place.
 *
 * Run: pnpm checkout:queue:unit
 */
import assert from "node:assert/strict";
import {
  CHECKOUT_PLACES,
  inCheckoutPlace,
  inStoreLine,
} from "../src/services/storefront/checkout-queue.ts";

/** Work that stays open until told to finish, and a log of what started and ended. */
const log = [];
function job(name, { store = name, alone = false } = {}) {
  let finish;
  const open = new Promise((resolve) => (finish = resolve));
  const work = async () => {
    log.push(`+${name}`);
    await open;
    log.push(`-${name}`);
    return name;
  };
  const done = inStoreLine(store, () => inCheckoutPlace(alone, work));
  return { done, finish };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const seen = () => log.splice(0).join(" ");

// 1. as many stores at once as there are places
assert.equal(CHECKOUT_PLACES, 3);
const [a, b, c, d] = ["a", "b", "c", "d"].map((name) => job(name));
await settle();
assert.equal(seen(), "+a +b +c", "three stores sell together, the fourth waits");
b.finish();
await settle();
assert.equal(seen(), "-b +d");

// 3. alone: after the running, before the waiting
const e = job("e");
const again = inCheckoutPlace(true, async () => log.push("again"));
await settle();
assert.equal(seen(), "", "it waits for a, c and d; e waits behind it");
for (const one of [a, c]) one.finish();
await settle();
assert.equal(seen(), "-a -c", "one is still running: neither starts");
d.finish();
await again;
await settle();
assert.equal(seen(), "-d again +e");
e.finish();
await Promise.all([a, b, c, d, e].map((one) => one.done));
seen();

// 2. one store, one at a time — though places are free
const first = job("first", { store: "s" });
const second = job("second", { store: "s" });
await settle();
assert.equal(seen(), "+first");
first.finish();
await settle();
assert.equal(seen(), "-first +second");
second.finish();
await second.done;
seen();

// 4. too late
const now = Date.now;
const slow = job("slow", { store: "s" });
const late = job("late", { store: "s" });
late.finish();
const refused = assert.rejects(late.done, { status: 503, code: "TRANSACTION_CONTENTION" });
await settle();
Date.now = () => now() + 20_001;
slow.finish();
await refused;
Date.now = now;
assert.equal(seen(), "+slow -slow", "the late one never ran");

// 5. held once, freed on a refusal
const held = await inStoreLine("g", () => inStoreLine("g", () => inCheckoutPlace(false, () => 7)));
assert.equal(held, 7, "a turn inside a turn does not wait for itself");
for (let n = 0; n < CHECKOUT_PLACES + 1; n += 1)
  await assert.rejects(
    inStoreLine("x", () =>
      inCheckoutPlace(false, async () => {
        throw new Error("refused");
      })
    ),
    /refused/
  );
assert.equal(await job("after", { store: "x" }).finish(), undefined);
await settle();
assert.equal(seen(), "+after -after", "every place was given back");

console.log(JSON.stringify({ suite: "checkout-queue", status: "passed" }));
