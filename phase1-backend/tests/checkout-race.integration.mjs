/**
 * المرحلة 23 — many shoppers, the last units, all at once.
 *
 * The plan names it the most dangerous scenario under load: concurrent orders competing for a
 * limited stock. Sixty strangers, each from his own address, put the same product in a cart and
 * press «اطلب» together while only ten are on the shelf.
 *
 *   1. Exactly ten orders exist, one per winner, and exactly ten units are held — none twice.
 *   2. Every loser gets a real answer: «نفدت الكمية» (422), never «مزدحمة» (503) and never a
 *      500. Before phase 23 this run gave 43–46 «مزدحمة» and, now and then, 500s (a deadlock
 *      the retry loop did not know) and only eight orders for ten units.
 *
 * Run: pnpm checkout:race
 */
import assert from "node:assert/strict";
import { checkoutStage, guestPurchase } from "./helpers/guest-purchase.mjs";

const SHOPPERS = 60;
const STOCK = 10;
// Each stranger has his own address, as he would in life: the per-address limits stay real.
const { base, prisma, testId, shop, close } = await checkoutStage("race");

try {
  const { store, product } = await shop(0, STOCK);
  const slug = store.slug;

  const attempt = (n) =>
    guestPurchase({
      base,
      ip: `198.51.${Math.floor(n / 250)}.${(n % 250) + 1}`,
      slug,
      productId: product.id,
      n,
      key: `${testId}-${n}`,
    });

  // Everyone at once: the carts first (so all sixty hold a line), then every checkout together.
  const started = Date.now();
  const results = await Promise.all(Array.from({ length: SHOPPERS }, (_, n) => attempt(n)));
  const elapsedMs = Date.now() - started;

  const won = results.filter((r) => r.stage === "checkout" && r.status === 201);
  const lost = results.filter((r) => !(r.stage === "checkout" && r.status === 201));
  const crashed = results.filter((r) => r.status >= 500);
  assert.deepEqual(crashed, [], "no shopper sees a server error");
  assert.equal(won.length, STOCK, `exactly ${STOCK} orders win`);
  for (const loser of lost)
    assert.equal(loser.payload?.error?.code, "INSUFFICIENT_AVAILABLE_STOCK", JSON.stringify(loser));

  const orders = await prisma.storeOrder.count({ where: { storeId: store.id } });
  assert.equal(orders, STOCK, "the database holds exactly the winners' orders");
  // An order holds its units by an active reservation (released when it completes or is
  // cancelled); the shelf number itself moves then. Held must equal the shelf, never exceed it.
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id },
    select: { stockQuantity: true },
  });
  const held = await prisma.inventoryReservation.aggregate({
    where: { storeId: store.id, status: "active" },
    _sum: { quantity: true },
  });
  assert.equal(variant.stockQuantity, STOCK, "the shelf number is untouched until delivery");
  assert.equal(held._sum.quantity, STOCK, "every unit is held by exactly one order — none twice");

  const codes = {};
  for (const loser of lost) {
    const key = `${loser.stage}:${loser.payload.error.code}`;
    codes[key] = (codes[key] ?? 0) + 1;
  }
  console.log(
    JSON.stringify({ suite: "checkout-race", status: "passed", won: won.length, codes, elapsedMs })
  );
} finally {
  await close();
}
