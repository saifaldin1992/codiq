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
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";

const testId = `race-${Date.now()}`;
const suffix = String(Date.now()).slice(-8);
const SHOPPERS = 60;
const STOCK = 10;
process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
// Each stranger has his own address, as he would in life: the per-address limits stay real.
process.env.CODIQ_TRUSTED_EDGE = "cloudflare";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);

const { createApp } = await import("../src/http/app.ts");
const { prisma } = await import("../src/db/prisma.ts");

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const shopper = (n) => {
  const browser = cookieBrowser(base);
  const ip = `198.51.${Math.floor(n / 250)}.${(n % 250) + 1}`;
  return {
    request: (path, init = {}) =>
      browser.request(path, { ...init, headers: { "cf-connecting-ip": ip, ...init.headers } }),
  };
};

try {
  const merchant = await registerMerchantDirect({
    ownerName: "صاحب المتجر",
    businessName: "متجر السباق",
    phone: `+96476${suffix}`,
    email: `${testId}.merchant@codiq.test`,
    password: "RaceMerchant!2026",
  });
  assert.equal(merchant.status, 201, JSON.stringify(merchant.payload));
  const store = await prisma.store.create({
    data: {
      merchantId: merchant.payload.account.id,
      name: "متجر السباق",
      slug: `${testId}-s`,
      defaultSubdomain: `${testId}-s`,
    },
  });
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const product = await prisma.product.create({
    data: {
      storeId: store.id,
      sku: "RACE-1",
      name: "آخر القطع",
      priceIqd: 20000,
      stockQuantity: STOCK,
      lowStockThreshold: 0,
    },
  });
  const slug = store.slug;

  const attempt = async (n) => {
    const me = shopper(n);
    const added = await me.request(`/store/${slug}/cart/items`, {
      method: "POST",
      body: { productId: product.id, quantity: 1 },
    });
    if (added.status !== 200) return { stage: "cart", ...added };
    const phone = `0790${String(1000000 + n).slice(-7)}`;
    const placed = await me.request(`/store/${slug}/checkout/guest`, {
      method: "POST",
      headers: { "idempotency-key": `${testId}-${n}` },
      body: {
        cartVersion: added.payload.cart.version,
        fullName: `متسوّق ${n}`,
        phone,
        address: {
          recipientName: `متسوّق ${n}`,
          fullAddress: "حي المنصور، شارع ١٤",
          city: "بغداد",
          governorate: "Baghdad",
          phoneContact: phone,
        },
        paymentMethodCode: "cod",
      },
    });
    return { stage: "checkout", ...placed };
  };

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
  server.close();
  await prisma.$disconnect();
}
