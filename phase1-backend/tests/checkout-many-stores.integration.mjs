/**
 * المرحلة 23 — forty shoppers, forty different stores, the same second.
 *
 * Measured on the load database (run-load.mjs, 100 stores): every checkout runs SERIALIZABLE,
 * and while a platform is young its indexes are a few pages that every store shares — so a
 * checkout in one store and a checkout in another read and write the same index pages and
 * PostgreSQL aborts one of them, though they share nothing a shopper could see. Twenty at once
 * gave ~20 orders and ~50 «الخدمة مزدحمة» a run; four at once gave every order and no refusal.
 *
 * Every one of these shoppers must get his order: nothing is scarce, nobody competes.
 *
 * Run: pnpm checkout:stores
 */
import assert from "node:assert/strict";
import { checkoutStage, guestPurchase } from "./helpers/guest-purchase.mjs";

const STORES = 40;
const { base, prisma, testId, shop, close } = await checkoutStage("many");

try {
  const shelves = [];
  for (let n = 0; n < STORES; n += 1) shelves.push(await shop(n, 50));

  const buy = ({ store, product }, n) =>
    guestPurchase({
      base,
      ip: `203.0.${Math.floor(n / 250)}.${(n % 250) + 1}`,
      slug: store.slug,
      productId: product.id,
      n,
      key: `${testId}-${n}`,
    });

  const started = Date.now();
  const results = await Promise.all(shelves.map(buy));
  const elapsedMs = Date.now() - started;
  const refused = results
    .filter((r) => !(r.stage === "checkout" && r.status === 201))
    .map((r) => `${r.stage}:${r.status}:${r.payload?.error?.code}`);
  assert.deepEqual(refused, [], "every shopper in every store gets his order");
  const orders = await prisma.storeOrder.count({
    where: { storeId: { in: shelves.map((s) => s.store.id) } },
  });
  assert.equal(orders, STORES, "one order per store, none lost, none twice");
  console.log(JSON.stringify({ suite: "checkout-many-stores", status: "passed", elapsedMs }));
} finally {
  await close();
}
