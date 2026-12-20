/**
 * Ideas study ج-12 — the shopper's record at THIS store's door, beside every order. Cash on
 * delivery lives on whether the parcel is taken: an order from a phone that refused twice
 * before deserves a confirmation call; one from a phone that took ten does not.
 *
 *   1. A phone's orders carry { orders, delivered, refused } on the list row and the detail.
 *   2. «refused» counts only a parcel turned back AT THE DOOR (out_for_delivery → returned),
 *      not a return after delivery.
 *   3. Another phone is a fresh record; the same phone at ANOTHER store is a fresh record —
 *      one store never sees what a shopper did at another (the per-store customer row).
 *   4. The payload carries counts only — never the phone it was keyed on.
 *
 * Run: pnpm delivery-record:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";

const testId = `dlrc-${Date.now()}`;
const digits = String(Date.now()).slice(-6);
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "delivery-record-test-secret-only-not-for-production"
);
const clearLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");

try {
  const storeOf = async (tag, n) => {
    const store = await merchantWithOneStore(request, prisma, {
      testId,
      tag,
      phone: `+9647${n}${String(Date.now()).slice(-8)}`,
      password: "DeliveryRecord!2026",
    });
    await prisma.deliveryRate.create({
      data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
    });
    const product = await prisma.product.create({
      data: {
        storeId: store.id,
        sku: `${testId}-${tag}`,
        name: "منتج",
        priceIqd: 10000,
        stockQuantity: 50,
      },
    });
    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { productId: product.id },
    });
    return { ...store, variantId: variant.id };
  };
  const a = await storeOf("a", 7);
  const b = await storeOf("b", 8);
  const phoneX = `07714${digits}`;
  const phoneY = `07715${digits}`;

  let seq = 0;
  const buy = async (store, phone) => {
    seq += 1;
    const shopper = cookieBrowser(base);
    await clearLimits();
    const added = await shopper.request(`/store/${store.slug}/cart/items`, {
      method: "POST",
      body: { variantId: store.variantId, quantity: 1 },
    });
    assert.equal(added.status, 200, JSON.stringify(added.payload));
    await clearLimits();
    const placed = await shopper.request(`/store/${store.slug}/checkout/guest`, {
      method: "POST",
      headers: { "idempotency-key": `${testId}-${seq}` },
      body: {
        cartVersion: added.payload.cart.version,
        fullName: "زبون السجلّ",
        phone,
        address: {
          recipientName: "زبون السجلّ",
          fullAddress: "الكرادة، شارع ٦٢",
          city: "بغداد",
          governorate: "Baghdad",
          phoneContact: phone,
        },
        paymentMethodCode: "cod",
      },
    });
    assert.equal(placed.status, 201, JSON.stringify(placed.payload));
    return placed.payload.order.id;
  };
  const ordersPath = (store) => `/merchant/stores/${store.slug}/orders`;
  const advance = async (store, orderId, statuses) => {
    for (const toStatus of statuses) {
      const current = await request(`${ordersPath(store)}/${orderId}`, { token: store.token });
      const moved = await request(`${ordersPath(store)}/${orderId}/status`, {
        method: "POST",
        token: store.token,
        body: { toStatus, expectedVersion: current.payload.order.version, returnReason: "other" },
      });
      assert.equal(moved.status, 200, `${toStatus}: ${JSON.stringify(moved.payload)}`);
    }
  };
  const toDoor = ["processing", "preparation", "out_for_delivery"];

  const taken = await buy(a, phoneX);
  const refusedAtDoor = await buy(a, phoneX);
  const returnedLater = await buy(a, phoneX);
  const pending = await buy(a, phoneX);
  const other = await buy(a, phoneY);
  const elsewhere = await buy(b, phoneX);
  await advance(a, taken, [...toDoor, "completed"]);
  await advance(a, refusedAtDoor, [...toDoor, "returned"]);
  await advance(a, returnedLater, [...toDoor, "completed", "returned"]);

  // ---------- 1 & 2. the list row and the detail say the same ----------
  const list = await request(ordersPath(a), { token: a.token });
  assert.equal(list.status, 200, JSON.stringify(list.payload));
  const row = (id) => list.payload.orders.find((order) => order.id === id);
  const xRecord = { orders: 4, delivered: 2, refused: 1 };
  for (const id of [taken, refusedAtDoor, returnedLater, pending]) {
    assert.deepEqual(row(id).deliveryRecord, xRecord, `list row ${id}`);
  }
  const detail = await request(`${ordersPath(a)}/${pending}`, { token: a.token });
  assert.equal(detail.status, 200, JSON.stringify(detail.payload));
  assert.deepEqual(detail.payload.order.deliveryRecord, xRecord);

  // ---------- 3. another phone, and the same phone at another store, start fresh ----------
  assert.deepEqual(row(other).deliveryRecord, { orders: 1, delivered: 0, refused: 0 });
  const atB = await request(`${ordersPath(b)}/${elsewhere}`, { token: b.token });
  assert.deepEqual(atB.payload.order.deliveryRecord, { orders: 1, delivered: 0, refused: 0 });

  // ---------- 4. counts only ----------
  assert.deepEqual(Object.keys(row(pending).deliveryRecord).sort(), [
    "delivered",
    "orders",
    "refused",
  ]);
  console.log("delivery-record: ok");
} finally {
  server.close();
  await prisma.$disconnect();
}
