/**
 * ق-525 — «استلام من المتجر»: an order its buyer comes for, with no address and no fee.
 *
 *   1. The merchant switches it on beside his delivery fees, only with a place on the map; the
 *      store's public settings say where, and say nothing while it is off.
 *   2. A guest and a signed-in shopper order it with a name and a number alone. Off, it is refused.
 *   3. The merchant sees it apart: in his list, on its page, on the invoice, in the new-order mail.
 *   4. «جاهز للاستلام» is what everyone reads where another order is on its way; nobody is told
 *      a courier is coming, and one never collected is not «refused at the door».
 *   5. The market asks for the same two things, and no address.
 *
 * Run: pnpm pickup:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { seedListedStore } from "./helpers/market-store.mjs";
import { registerTestShopper } from "./helpers/market-shopper.mjs";

const testId = `pick-${Date.now()}`;
const digits = String(Date.now()).slice(-6);
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "pickup-test-secret-only-not-for-production"
);
const { renderMessage } = await import("../src/notifications/outbox/render.ts");
const READY = "جاهز للاستلام";

try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96478${String(Date.now()).slice(-8)}`,
    password: "PickItUp!2026",
  });
  const { token } = store;
  const own = `/merchant/stores/${store.slug}`;
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const product = await prisma.product.create({
    data: {
      ...{ storeId: store.id, sku: testId, name: "ساعة", priceIqd: 10000, stockQuantity: 20 },
    },
  });
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id },
  });

  const mailsOn = { isEnabled: true, configuration: {} };
  await prisma.notificationSettings.upsert({
    where: { storeId: store.id },
    create: { storeId: store.id, ...mailsOn },
    update: mailsOn,
  });

  // ---------- 1. the merchant's switch ----------
  const set = (body, by = token, slug = store.slug) =>
    request(`/merchant/stores/${slug}/pickup`, { method: "PUT", token: by, body });
  const place = { latitude: 33.31, longitude: 44.42, addressLine: "الكرادة، شارع ٦٢" };
  const publicPickup = async () =>
    (await request(`/store/${store.slug}/public-config`)).payload.pickup;
  const nowhere = { latitude: null, longitude: null, addressLine: null };
  assert.equal((await set({ enabled: true, ...nowhere })).status, 422, "it needs a place");
  assert.equal((await set({ enabled: false, ...nowhere, latitude: 33 })).status, 422);
  assert.equal((await set({ enabled: true, ...place, latitude: 120 })).status, 422);
  assert.equal((await set({ enabled: true, ...place }, "")).status, 401);
  const others = (await prisma.store.findUniqueOrThrow({ where: { id: store.id } })).merchantId;
  const { store: listed, product: sold } = await seedListedStore(prisma, {
    ...{ merchantId: others, testId, label: "m" },
  });
  assert.equal((await set({ enabled: true, ...place }, token, listed.slug)).status, 403);
  assert.equal((await set({ enabled: false, ...place })).status, 200);
  assert.equal(await publicPickup(), undefined, "off, the shopper is told nothing");

  const guest = async (key, extra) => {
    await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
    const shopper = cookieBrowser(base);
    const added = await shopper.request(`/store/${store.slug}/cart/items`, {
      method: "POST",
      body: { variantId: variant.id, quantity: 1 },
    });
    assert.equal(added.status, 200, JSON.stringify(added.payload));
    const placed = await shopper.request(`/store/${store.slug}/checkout/guest`, {
      method: "POST",
      headers: { "idempotency-key": `${testId}-${key}` },
      body: {
        ...{ cartVersion: added.payload.cart.version, fullName: "زينب علي" },
        ...{ phone: `07716${digits}`, paymentMethodCode: "cod", ...extra },
      },
    });
    return { shopper, placed };
  };
  const refused = (await guest("off", { fulfilment: "pickup" })).placed;
  assert.equal(refused.payload.error?.code, "PICKUP_NOT_AVAILABLE");
  const on = await set({ enabled: true, ...place });
  assert.deepEqual(on.payload, { pickup: { enabled: true, ...place } });
  assert.deepEqual((await request(`${own}/pickup`, { token })).payload, on.payload);
  assert.deepEqual(await publicPickup(), { latitude: 33.31, longitude: 44.42 });

  // ---------- 2. a name and a number, and nothing else ----------
  const rowOf = (id) => prisma.storeOrder.findUniqueOrThrow({ where: { id } });
  const whereTo = (row) => [
    ...[row.fulfilment, row.customerName, row.recipientPhone, row.deliveryFeeIqd, row.totalIqd],
    ...[row.shippingGovernorate, row.shippingAddressLine1, row.shippingAddressLine2],
  ];
  const { shopper, placed } = await guest("guest", { fulfilment: "pickup" });
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  const { order } = placed.payload;
  const nothing = [0, 10000, null, null, null];
  assert.deepEqual(whereTo(await rowOf(order.id)), [
    ...["pickup", "زينب علي", `+9647716${digits}`],
    ...nothing,
  ]);
  const customerId = (await rowOf(order.id)).customerId;
  assert.equal(await prisma.customerAddress.count({ where: { customerId } }), 0);
  const carried = (await guest("no-address", {})).placed;
  assert.equal(carried.payload.error?.code, "INVALID_ADDRESS", "a delivery still asks where to");

  const signedIn = async (key, contact) => {
    const added = await shopper.request(`/store/${store.slug}/cart/items`, {
      method: "POST",
      body: { variantId: variant.id, quantity: 1 },
    });
    return shopper.request(`/store/${store.slug}/checkout`, {
      method: "POST",
      headers: { "idempotency-key": `${testId}-${key}` },
      body: {
        ...{ cartVersion: added.payload.cart.version, paymentMethodCode: "cod" },
        ...{ fulfilment: "pickup", contact },
      },
    });
  };
  const brother = { recipientName: "أخي أحمد", phoneContact: `07717${digits}` };
  const his = await signedIn("signed", brother);
  assert.equal(his.status, 201, JSON.stringify(his.payload));
  assert.deepEqual(whereTo(await rowOf(his.payload.order.id)), [
    ...["pickup", "أخي أحمد", `+9647717${digits}`],
    ...nothing,
  ]);

  // ---------- 3. the merchant sees it apart ----------
  const list = (await request(`${own}/orders`, { token })).payload.orders;
  assert.equal(list.find((row) => row.id === order.id).fulfilment, "pickup");
  const mails = await prisma.notificationOutbox.findMany({
    where: { orderId: order.id, eventType: "order.created", recipientKind: "merchant" },
  });
  assert.equal(mails.length, 1);
  assert.match(renderMessage(mails[0]).body, /الاستلام: من المتجر/);
  const sheet = await request(`${own}/orders/print/sheet?ids=${order.id}`, { token });
  assert.equal(sheet.payload.orders[0].fulfilment, "pickup");

  // ---------- 4. «جاهز للاستلام» ----------
  const move = async (id, ...steps) => {
    for (const toStatus of steps) {
      const { version: expectedVersion } = await rowOf(id);
      const moved = await request(`${own}/orders/${id}/status`, {
        ...{ method: "POST", token },
        body: {
          ...{ toStatus, expectedVersion },
          ...(toStatus === "returned" ? { returnReason: "unreachable" } : {}),
        },
      });
      assert.equal(moved.status, 200, `${toStatus}: ${JSON.stringify(moved.payload)}`);
    }
  };
  await prisma.storeOrder.update({
    where: { id: order.id },
    data: { customerEmail: `${testId}@shopper.test` },
  });
  await move(order.id, "processing", "preparation", "out_for_delivery");
  const told = await prisma.notificationOutbox.findMany({
    where: { orderId: order.id, recipientKind: "customer" },
    orderBy: { createdAt: "asc" },
  });
  assert.equal(told.filter((row) => row.eventType === "order.courier_dispatched").length, 0);
  assert.match(renderMessage(told.at(-1)).body, new RegExp(`إلى ${READY}`));
  const panel = (await request(`${own}/orders/${order.id}/whatsapp`, { token })).payload;
  const ready = panel.templates.find((entry) => entry.key === "courierDispatched");
  assert.equal(ready.label, READY);
  assert.match(ready.body, /جاهز للاستلام من/);
  assert.doesNotMatch(ready.body, /مندوب|طريقه/);
  const tracked = await request(`/store/${store.slug}/orders/track`, {
    method: "POST",
    body: { orderNumber: order.orderNumber, phone: `07716${digits}` },
  });
  assert.equal(tracked.payload.order?.pickup, true, JSON.stringify(tracked.payload));
  await move(order.id, "returned");
  const seen = (await request(`${own}/orders/${order.id}`, { token })).payload.order;
  assert.equal(seen.deliveryRecord.refused, 0, "nobody carried it, so no door refused it");
  const again = (await request(`${own}/orders`, { token })).payload.orders;
  assert.equal(again.find((row) => row.id === order.id).deliveryRecord.refused, 0);

  // ---------- 5. the market ----------
  const { latitude, longitude } = place;
  await prisma.store.update({
    where: { id: listed.id },
    data: { pickupEnabled: true, latitude, longitude },
  });
  const market = cookieBrowser(base);
  await registerTestShopper(market.request, prisma, `07718${digits}`);
  const buy = async (key, body) => {
    const added = await market.request("/market/cart/items", {
      method: "POST",
      body: { productId: sold.id, quantity: 1 },
    });
    assert.equal(added.status, 200, JSON.stringify(added.payload));
    return market.request(`/market/checkout/${listed.slug}`, {
      method: "POST",
      headers: { "idempotency-key": `${testId}-${key}` },
      body: { fulfilment: "pickup", paymentMethodCode: "cod", ...body },
    });
  };
  const typed = await buy("market", { contact: brother });
  assert.equal(typed.status, 201, JSON.stringify(typed.payload));
  assert.deepEqual(whereTo(await rowOf(typed.payload.order.id)), [
    ...["pickup", "أخي أحمد", `+9647717${digits}`],
    ...nothing,
  ]);
  const own2 = await buy("market-own", {});
  assert.equal(own2.status, 201, JSON.stringify(own2.payload));
  assert.equal((await rowOf(own2.payload.order.id)).recipientPhone, `+9647718${digits}`);
  await prisma.storeOrder.update({
    where: { id: typed.payload.order.id },
    data: { status: "out_for_delivery" },
  });
  const inMarket = await market.request(`/market/orders/${typed.payload.order.id}`);
  assert.equal(inMarket.payload.order.statusLabel, READY);
  const noAddress = await buy("market-carried", { fulfilment: "delivery" });
  assert.equal(noAddress.payload.error?.code, "INVALID_ADDRESS");

  console.log(JSON.stringify({ suite: "pickup", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
