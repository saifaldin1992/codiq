/**
 * Ideas study ج-7 — how long delivery takes, per governorate: «يصلك خلال ١–٣ أيّام» before he pays.
 *
 *   1. The merchant sets a window (from–to days) beside each governorate's fee, and clears it.
 *   2. A window that runs backwards, or past thirty days, is refused.
 *   3. The public delivery areas carry the window where one is set — and nothing where it is not.
 *   4. The market's checkout summary carries it for the shopper's address.
 *
 * Run: pnpm delivery-days:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { seedListedStore } from "./helpers/market-store.mjs";
import { addHomeAddress, registerTestShopper } from "./helpers/market-shopper.mjs";

const testId = `dlds-${Date.now()}`;
const digits = String(Date.now()).slice(-6);
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "delivery-days-test-secret-only-not-for-production"
);

try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96479${String(Date.now()).slice(-8)}`,
    password: "DeliveryDays!2026",
  });
  for (const governorate of ["Baghdad", "Basra"])
    await prisma.deliveryRate.upsert({
      where: { storeId_governorate: { storeId: store.id, governorate } },
      create: { storeId: store.id, governorate, amountIqd: 3000, isEnabled: true },
      update: { amountIqd: 3000, isEnabled: true },
    });
  const put = (governorate, body) =>
    request(`/merchant/stores/${store.slug}/delivery-rates/${governorate}`, {
      method: "PUT",
      token: store.token,
      body,
    });

  // ---------- 1. the merchant sets a window ----------
  const set = await put("Baghdad", { days: { min: 1, max: 3 } });
  assert.equal(set.status, 200, JSON.stringify(set.payload));
  assert.deepEqual([set.payload.rate.minDays, set.payload.rate.maxDays], [1, 3]);
  assert.equal(set.payload.rate.amountIqd, 3000, "the fee is untouched");
  const listed = await request(`/merchant/stores/${store.slug}/delivery-rates`, {
    token: store.token,
  });
  const baghdad = listed.payload.rates.find((rate) => rate.governorate === "Baghdad");
  assert.deepEqual([baghdad.minDays, baghdad.maxDays], [1, 3]);

  // ---------- 2. refused shapes ----------
  for (const days of [
    { min: 3, max: 1 },
    { min: 1, max: 31 },
    { min: -1, max: 2 },
  ]) {
    const refused = await put("Baghdad", { days });
    assert.equal(refused.status, 422, JSON.stringify(days));
  }

  // ---------- 3. the public areas carry it where it is set ----------
  const areas = (await request(`/store/${store.slug}/delivery-areas`)).payload.areas;
  assert.deepEqual(areas.find((area) => area.key === "Baghdad").days, { min: 1, max: 3 });
  assert.equal("days" in areas.find((area) => area.key === "Basra"), false, "none set, none said");

  // ---------- cleared ----------
  const cleared = await put("Baghdad", { days: null });
  assert.equal(cleared.status, 200, JSON.stringify(cleared.payload));
  assert.deepEqual([cleared.payload.rate.minDays, cleared.payload.rate.maxDays], [null, null]);

  // ---------- 4. the market summary carries it for his address ----------
  const merchantId = (await prisma.store.findUniqueOrThrow({ where: { id: store.id } }))
    .merchantId;
  const { store: listedStore, product } = await seedListedStore(prisma, {
    merchantId,
    testId,
    label: "m",
  });
  await prisma.deliveryRate.update({
    where: { storeId_governorate: { storeId: listedStore.id, governorate: "Baghdad" } },
    data: { minDays: 2, maxDays: 4 },
  });
  const market = cookieBrowser(base);
  const phone = `07716${digits}`;
  await registerTestShopper(market.request, prisma, phone);
  const home = await addHomeAddress(market.request, prisma, phone);
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id },
  });
  const added = await market.request("/market/cart/items", {
    method: "POST",
    body: { productId: product.id, variantId: variant.id, quantity: 1 },
  });
  assert.equal(added.status, 200, JSON.stringify(added.payload));
  const summary = (
    await market.request(`/market/checkout/${listedStore.slug}?addressId=${home.id}`)
  ).payload;
  assert.deepEqual(summary.delivery.days, { min: 2, max: 4 }, JSON.stringify(summary.delivery));

  console.log(JSON.stringify({ suite: "delivery-days", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
