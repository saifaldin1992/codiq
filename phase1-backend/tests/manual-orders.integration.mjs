/**
 * Ideas study ج-1 — the order a merchant enters by hand, under the owner's four decisions of
 * 2026-12-14:
 *
 *   1. it lands on the store's customer with that phone, or on a new guest row;
 *   2. it may be entered while the store is on vacation, not while it is suspended;
 *   3. money already received is recorded with its method, never above the total;
 *   4. a discount per line up to the line's price, and the delivery fee from the governorate
 *      table unless the merchant types another.
 *
 * And from creation on it is an ordinary order: reserved stock, the state machine, the ledger.
 *
 * Run: pnpm manual-orders:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `mord-${Date.now()}`;
const digits = String(Date.now()).slice(-6);
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "manual-orders-test-secret-only-not-for-production"
);

try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96479${String(Date.now()).slice(-8)}`,
    password: "ManualOrders!2026",
  });
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const variantOf = async (sku, priceIqd, stockQuantity) => {
    const product = await prisma.product.create({
      data: { storeId: store.id, sku, name: `منتج ${sku}`, priceIqd, stockQuantity },
    });
    return prisma.productVariant.findFirstOrThrow({ where: { productId: product.id } });
  };
  const shirt = await variantOf(`${testId}-A`, 10000, 5);
  const cap = await variantOf(`${testId}-B`, 4000, 2);
  const known = await prisma.customer.create({
    data: {
      storeId: store.id,
      fullName: "زبون قديم",
      phone: `+9647701${digits}`,
      phoneNormalized: `+9647701${digits}`,
      isGuest: false,
      passwordHash: "x",
    },
  });
  let key = 0;
  const send = (body) =>
    request(`/merchant/stores/${store.slug}/manual-orders`, {
      method: "POST",
      token: store.token,
      body: { idempotencyKey: `${testId}-key-${(key += 1)}`, ...body },
    });
  const baghdad = { governorate: "بغداد", city: "الكرادة", landmark: "شارع ٦٢، دار ٤" };
  const firstBody = {
    idempotencyKey: `${testId}-first`,
    customer: { fullName: "زبون بالهاتف", phone: `07701${digits}` },
    address: baghdad,
    items: [
      { variantId: shirt.id, quantity: 2, discountIqd: 1500 },
      { variantId: cap.id, quantity: 1 },
    ],
    received: { amountIqd: 5000, method: "zaincash" },
  };

  // ---------- (1) + (3) + (4): the known customer, the line discount, the table fee ----------
  const first = await request(`/merchant/stores/${store.slug}/manual-orders`, {
    method: "POST",
    token: store.token,
    body: firstBody,
  });
  assert.equal(first.status, 201, JSON.stringify(first.payload));
  const order = first.payload.order;
  assert.equal(order.customerId, known.id, "the store's customer with that phone");
  assert.equal(order.source, "manual");
  assert.equal(order.status, "new");
  assert.equal(order.subtotalIqd, 24000);
  assert.equal(order.discountIqd, 1500, "the sum of the line discounts");
  assert.equal(order.deliveryFeeIqd, 3000, "the governorate table's fee");
  assert.equal(order.totalIqd, 25500);
  assert.equal(order.receivedIqd, 5000);
  assert.equal(order.receivedMethod, "zaincash");
  assert.equal(order.paymentStatus, "partially_paid");
  assert.equal(order.shippingGovernorate, "Baghdad");
  const shirtLine = order.items.find((item) => item.variantId === shirt.id);
  assert.equal(shirtLine.discountIqd, 1500);
  assert.equal(shirtLine.lineTotalIqd, 20000, "the line total stays unit × quantity");
  const reserved = await prisma.inventoryReservation.findMany({
    where: { orderId: order.id, status: "active" },
  });
  assert.equal(reserved.length, 2, "its stock is reserved like a checkout's");

  // ---------- a second tap is the same order ----------
  const again = await request(`/merchant/stores/${store.slug}/manual-orders`, {
    method: "POST",
    token: store.token,
    body: firstBody,
  });
  assert.equal(again.status, 200, JSON.stringify(again.payload));
  assert.equal(again.payload.order.id, order.id);
  const reused = await request(`/merchant/stores/${store.slug}/manual-orders`, {
    method: "POST",
    token: store.token,
    body: { ...firstBody, note: "غيّر" },
  });
  assert.equal(reused.status, 409, "the same key for a different order");

  // ---------- (1): a new number makes a guest row ----------
  const stranger = { fullName: "زبون جديد", phone: `07801${digits}` };
  const pickup = await send({
    customer: stranger,
    fulfilment: "pickup",
    items: [{ variantId: shirt.id, quantity: 1 }],
    received: { amountIqd: 10000, method: "cash" },
  });
  assert.equal(pickup.status, 201, JSON.stringify(pickup.payload));
  assert.equal(pickup.payload.order.deliveryFeeIqd, 0, "pick-up costs nothing");
  assert.equal(pickup.payload.order.paymentStatus, "paid");
  const guest = await prisma.customer.findUniqueOrThrow({
    where: { id: pickup.payload.order.customerId },
  });
  assert.equal(guest.isGuest, true);
  assert.equal(guest.phoneNormalized, `+9647801${digits}`);

  // ---------- refusals, each by name ----------
  const lines = await send({
    customer: stranger,
    address: baghdad,
    items: [
      { variantId: shirt.id, quantity: 1, discountIqd: 10001 },
      { variantId: cap.id, quantity: 2 },
    ],
  });
  assert.equal(lines.status, 422, JSON.stringify(lines.payload));
  assert.equal(lines.payload.error.code, "MANUAL_ORDER_LINES_REFUSED");
  assert.deepEqual(
    lines.payload.error.lines.map((line) => line.reason).sort(),
    ["discount_over_price", "insufficient_stock"],
    "both lines named at once: the cap has 1 left after the first order's reservation"
  );
  const tooMuch = await send({
    customer: stranger,
    address: baghdad,
    items: [{ variantId: cap.id, quantity: 1 }],
    received: { amountIqd: 7001, method: "cash" },
  });
  assert.equal(tooMuch.payload.error?.code, "RECEIVED_EXCEEDS_TOTAL");
  const basra = { governorate: "البصرة", landmark: "العشار، دار ٢" };
  const noRate = await send({
    customer: stranger,
    address: basra,
    items: [{ variantId: cap.id, quantity: 1 }],
  });
  assert.equal(noRate.payload.error?.code, "DELIVERY_UNAVAILABLE_FOR_GOVERNORATE");
  const typedFee = await send({
    customer: stranger,
    address: basra,
    deliveryFeeIqd: 6000,
    items: [{ variantId: cap.id, quantity: 1 }],
  });
  assert.equal(typedFee.status, 201, "a typed fee needs no table row");
  assert.equal(typedFee.payload.order.deliveryFeeIqd, 6000);
  const noAddress = await send({
    customer: stranger,
    items: [{ variantId: shirt.id, quantity: 1 }],
  });
  assert.equal(noAddress.status, 422, "a delivery needs an address");

  // ---------- (2): vacation allows it, suspension does not ----------
  await prisma.store.update({ where: { id: store.id }, data: { status: "paused" } });
  const onVacation = await send({
    customer: stranger,
    fulfilment: "pickup",
    items: [{ variantId: shirt.id, quantity: 1 }],
  });
  assert.equal(onVacation.status, 201, JSON.stringify(onVacation.payload));
  await prisma.store.update({ where: { id: store.id }, data: { status: "suspended" } });
  const suspended = await send({
    customer: stranger,
    fulfilment: "pickup",
    items: [{ variantId: shirt.id, quantity: 1 }],
  });
  assert.equal(suspended.payload.error?.code, "STORE_NOT_ACCEPTING_ORDERS");
  await prisma.store.update({ where: { id: store.id }, data: { status: "active" } });
  await prisma.customer.update({ where: { id: known.id }, data: { isActive: false } });
  const blocked = await send({
    customer: { fullName: "زبون قديم", phone: `07701${digits}` },
    fulfilment: "pickup",
    items: [{ variantId: shirt.id, quantity: 1 }],
  });
  assert.equal(blocked.payload.error?.code, "CUSTOMER_DISABLED");

  // ---------- an ordinary order from here: completion spends the stock and books the money ----
  let version = order.version;
  for (const toStatus of ["processing", "preparation", "out_for_delivery", "completed"]) {
    const moved = await request(`/merchant/stores/${store.slug}/orders/${order.id}/status`, {
      method: "POST",
      token: store.token,
      body: { toStatus, expectedVersion: version },
    });
    assert.equal(moved.status, 200, `${toStatus}: ${JSON.stringify(moved.payload)}`);
    version += 1;
  }
  const shelf = await prisma.productVariant.findUniqueOrThrow({ where: { id: shirt.id } });
  assert.equal(shelf.stockQuantity, 3, "the two shirts left the shelf at completion");
  const entry = await prisma.ledgerEntry.findFirstOrThrow({
    where: { orderId: order.id, entryType: "order_completed" },
  });
  const done = await prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id } });
  assert.equal(done.receivedIqd, 5000, "what he took beforehand stays as he wrote it");
  assert.equal(
    entry.receivedByMerchantIqd,
    done.totalIqd,
    "ق-408: the rest reached him at the door"
  );
  assert.equal(done.paymentStatus, "paid", "ق-408: a delivered order is a paid order");
  assert.equal(entry.subtotalIqd, 22500, "the commission base is the sale less its discount");
  console.log(JSON.stringify({ suite: "manual-orders", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
