/**
 * ق-476 — a store delivers from its first day.
 *
 *   1. A merchant signs up, adds one product and touches no delivery setting: a guest in each of
 *      the nineteen governorates orders, at the one suggested price.
 *   2. The prices say they are suggested until he answers: a price or a switch he writes answers
 *      for its own row, a delivery window for none, «اعتمد الأسعار» for all of them. The first
 *      path's step is done when none is left and something is still switched on.
 *   3. «طبّق على الكل» switches every governorate on at his price, zero included.
 *   4. Rows written before this, or by the merchant, are not suggestions; and accepting needs
 *      the settings permission of that very store.
 *
 * Run: pnpm delivery-first-day:test
 */
import assert from "node:assert/strict";
import { GOVERNORATE_KEYS } from "../../shared/geo/governorates.ts";
import { firstDayStores } from "./helpers/first-day-store.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { hireOrderStaff } from "./helpers/order-staff.mjs";

const testId = `firstday-${Date.now().toString(36)}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "delivery-first-day-test-secret-only-not-for-production"
);
const { SUGGESTED_DELIVERY_IQD } = await import("../src/services/store-bootstrap.service.ts");
const { signUp, addProduct, guestOrder } = firstDayStores({ prisma, base, request, testId });

try {
  const a = await signUp("a", 1);
  const at = `/merchant/stores/${a.slug}`;
  const rates = async (store = a) => {
    const answer = await request(`/merchant/stores/${store.slug}/delivery-rates`, store);
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload.rates;
  };
  const put = (path, body) => request(`${at}${path}`, { method: "PUT", token: a.token, body });
  const reviewed = async () => {
    const answer = await request(`${at}/onboarding`, a);
    return answer.payload.onboarding.steps.find(({ key }) => key === "delivery_enabled").done;
  };
  const waiting = async () => (await rates()).filter((rate) => rate.isSuggested).length;

  // ── 1. the first day ─────────────────────────────────────────────────────
  const product = await addProduct(a, { stockQuantity: 50 });
  assert.equal(GOVERNORATE_KEYS.length, 19);
  for (const [n, governorate] of GOVERNORATE_KEYS.entries()) {
    const placed = await guestOrder(a, product.id, governorate, n);
    assert.equal(placed.status, 201, `${governorate}: ${JSON.stringify(placed.payload)}`);
    assert.equal(placed.payload.order.deliveryFeeIqd, SUGGESTED_DELIVERY_IQD, governorate);
  }
  assert.equal(await prisma.storeOrder.count({ where: { storeId: a.id } }), 19);

  // ── 2. his review ────────────────────────────────────────────────────────
  assert.equal(await waiting(), 19);
  assert.equal(await reviewed(), false, "it delivers, and the prices are still not his");
  await put("/delivery-rates/Baghdad", { days: { min: 1, max: 2 } });
  assert.equal(await waiting(), 19, "a delivery window says nothing about the price");
  await put("/delivery-rates/Baghdad", { amountIqd: 3000 });
  await put("/delivery-rates/Basra", { isEnabled: false });
  assert.equal(await waiting(), 17);
  assert.equal(await reviewed(), false);
  const accepted = await request(`${at}/delivery-rates/accept`, { method: "POST", token: a.token });
  assert.equal(accepted.status, 200, JSON.stringify(accepted.payload));
  assert.equal(accepted.payload.rates.length, 19);
  const now = Object.fromEntries((await rates()).map((rate) => [rate.governorate, rate]));
  assert.deepEqual([now.Baghdad.amountIqd, now.Basra.isEnabled], [3000, false], "his own stand");
  assert.deepEqual([now.Erbil.amountIqd, now.Erbil.isEnabled], [SUGGESTED_DELIVERY_IQD, true]);
  assert.equal(await waiting(), 0);
  assert.equal(await reviewed(), true);

  // ── 3. one price on all of them ──────────────────────────────────────────
  await prisma.deliveryRate.updateMany({ where: { storeId: a.id }, data: { isEnabled: false } });
  assert.equal(await reviewed(), false, "nothing switched on: nobody can finish an order");
  for (const amountIqd of [4000, 0]) {
    const all = await put("/delivery-rates", { amountIqd });
    assert.equal(all.status, 200, JSON.stringify(all.payload));
    assert.ok(all.payload.rates.every((rate) => rate.isEnabled && rate.amountIqd === amountIqd));
  }
  assert.equal(await reviewed(), true);
  const free = await guestOrder(a, product.id, "Basra", 30);
  assert.equal(free.payload.order.deliveryFeeIqd, 0);
  const b = await signUp("b", 2);
  await request(`/merchant/stores/${b.slug}/delivery-rates`, {
    method: "PUT",
    token: b.token,
    body: { amountIqd: 6000 },
  });
  assert.ok(
    (await rates(b)).every((rate) => !rate.isSuggested),
    "a price for all is his answer"
  );

  // ── 4. what is not a suggestion, and who may accept ──────────────────────
  await prisma.deliveryRate.deleteMany({ where: { storeId: b.id } });
  const row = { storeId: b.id, governorate: "Baghdad", amountIqd: 0 };
  const old = await prisma.deliveryRate.create({ data: row });
  assert.deepEqual([old.isSuggested, old.isEnabled], [false, false]);
  await prisma.deliveryRate.updateMany({ where: { storeId: a.id }, data: { isSuggested: true } });
  const staff = await hireOrderStaff(request, base, { ...a, testId });
  for (const [token, status] of [
    [b.token, 403],
    [staff, 403],
    [undefined, 401],
  ])
    assert.equal(
      (await request(`${at}/delivery-rates/accept`, { method: "POST", token })).status,
      status
    );
  assert.equal(await waiting(), 19);

  console.log(JSON.stringify({ suite: "delivery-first-day", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
