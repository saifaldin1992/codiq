/**
 * ق-315 (س-8) — the shopper chooses «استبدال» or «استرداد», and each store sets its window.
 *
 *   1. the window is a store setting: 7 days by default, 1–15, never past the finance window;
 *   2. a request outside the STORE's window is refused even while the finance window is open;
 *   3. a request carries its kind, refund by default (the API before ق-315 keeps working);
 *   4. an approved EXCHANGE leaves the delivered order and its money alone, and sends a new
 *      order at no price with the same lines, reserved stock and source `exchange`;
 *   5. an exchange the shelf cannot cover is refused and the request stays open;
 *   6. the market asks with a kind too;
 *   7. ق-557: while a replacement is on its way the money of its order does not go back, from the
 *      request or from the orders page; once it is stopped it does. An order already returned has
 *      no replacement sent.
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { Client } from "pg";

const testId = `rx-${Date.now()}`;
process.env.SESSION_JWT_SECRET = process.env.SESSION_JWT_SECRET ?? "rx-test-secret-only";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const testDatabaseUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = testDatabaseUrl;
process.env.CODIQ_POSTGRES_URL = testDatabaseUrl;

const { createApp } = await import("../src/http/app.ts");
const { prisma } = await import("../src/db/prisma.ts");

const sql = new Client({ connectionString: process.env.DATABASE_URL });
await sql.connect();
const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

async function request(path, { method = "GET", body, token } = {}) {
  if (method !== "GET") await sql.query("DELETE FROM storefront_rate_limits");
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(method === "GET" ? {} : { origin: base }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, payload: await response.json().catch(() => null) };
}

try {
  const merchant = await registerMerchantDirect({
    ownerName: "صاحب المتجر",
    phone: `+9647${String(Date.now()).slice(-9)}`,
    email: `${testId}@codiq.test`,
    password: "rx-merchant-pass",
    businessName: "تجارة الاستبدال",
  });
  assert.equal(merchant.status, 201, JSON.stringify(merchant.payload));
  const store = await prisma.store.create({
    data: {
      merchantId: merchant.payload.account.id,
      name: "متجر الاستبدال",
      slug: testId,
      defaultSubdomain: testId,
    },
  });
  const token = (
    await request("/auth/merchant/login", {
      method: "POST",
      body: { identifier: `${testId}@codiq.test`, password: "rx-merchant-pass" },
    })
  ).payload.accessToken;
  const product = await prisma.product.create({
    data: { storeId: store.id, sku: `${testId}-P`, name: "قميص", priceIqd: 20000, isActive: true },
  });
  const variant = await prisma.productVariant.update({
    where: {
      id: (
        await prisma.productVariant.findFirstOrThrow({
          where: { productId: product.id, isDefault: true },
        })
      ).id,
    },
    data: { sku: `${testId}-P-D`, stockQuantity: 5, priceIqd: 20000 },
  });
  const email = `${testId}.buyer@codiq.test`;
  const created = await request(`/store/${store.slug}/account/register`, {
    method: "POST",
    body: {
      phone: `+9647${String(Date.now() + 7).slice(-9)}`,
      email,
      password: "RxShopperPass2026!",
      fullName: "زبون الاستبدال",
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  const buyer = await prisma.customer.findFirstOrThrow({ where: { storeId: store.id, email } });
  const buyerToken = created.payload.accessToken;

  let seq = 0;
  async function completedOrder(quantity = 2) {
    seq += 1;
    const order = await prisma.storeOrder.create({
      data: {
        storeId: store.id,
        customerId: buyer.id,
        orderNumber: `RX-${seq}`,
        status: "new",
        customerName: "زبون الاستبدال",
        recipientPhone: "+9647100000004",
        shippingGovernorate: "بغداد",
        shippingAddressLine1: "شارع 1",
        subtotalIqd: 20000 * quantity,
        deliveryFeeIqd: 3000,
        totalIqd: 20000 * quantity + 3000,
        items: {
          create: [
            {
              productId: product.id,
              variantId: variant.id,
              sku: variant.sku,
              productName: "قميص",
              quantity,
              unitPriceIqd: 20000,
              lineTotalIqd: 20000 * quantity,
            },
          ],
        },
      },
    });
    let version = 1;
    for (const toStatus of ["processing", "preparation", "out_for_delivery", "completed"]) {
      const moved = await request(`/merchant/stores/${store.slug}/orders/${order.id}/status`, {
        method: "POST",
        token,
        body: { toStatus, expectedVersion: version },
      });
      assert.equal(moved.status, 200, `${toStatus}: ${JSON.stringify(moved.payload)}`);
      version = moved.payload.order.version;
    }
    return order;
  }
  const settingsPath = `/merchant/stores/${store.slug}/settings/returns`;
  const askPath = (id) => `/store/${store.slug}/account/orders/${id}/returns`;
  const decide = (id, body) =>
    request(`/merchant/stores/${store.slug}/returns/${id}/decision`, {
      method: "POST",
      token,
      body,
    });

  // 1. The window is a store setting.
  const initial = await request(settingsPath, { token });
  assert.equal(initial.status, 200, JSON.stringify(initial.payload));
  assert.equal(initial.payload.returns.windowDays, 7, "ق-315: 7 days by default");
  const tooLong = await request(settingsPath, { method: "PUT", token, body: { windowDays: 16 } });
  assert.equal(tooLong.status, 422, "ق-315: never past the 15-day finance window");
  const set = await request(settingsPath, { method: "PUT", token, body: { windowDays: 10 } });
  assert.equal(set.status, 200, JSON.stringify(set.payload));
  assert.equal(set.payload.returns.windowDays, 10);

  // 2. The store's window, not the finance one, closes the door.
  seq += 1;
  const aged = await prisma.storeOrder.create({
    data: {
      storeId: store.id,
      customerId: buyer.id,
      orderNumber: `RX-${seq}`,
      status: "completed",
      customerName: "زبون",
      recipientPhone: "+9647100000004",
      subtotalIqd: 20000,
      deliveryFeeIqd: 0,
      totalIqd: 20000,
    },
  });
  await sql.query(
    `INSERT INTO ledger_entries (store_id, order_id, entry_type, subtotal_iqd, delivery_fee_iqd,
       commission_iqd, commission_bps, plan_code, note, created_at)
     VALUES ($1, $2, 'order_completed', 20000, 0, 600, 300, 'free', 'aged', now() - interval '11 days')`,
    [store.id, aged.id]
  );
  const late = await request(askPath(aged.id), {
    method: "POST",
    token: buyerToken,
    body: { reason: "متأخر", kind: "refund" },
  });
  assert.equal(late.payload?.error?.code, "RETURN_WINDOW_CLOSED", JSON.stringify(late.payload));

  // 3. Kind travels with the request; refund by default.
  const order = await completedOrder(2);
  const completion = await prisma.ledgerEntry.findFirstOrThrow({
    where: { orderId: order.id, entryType: "order_completed" },
  });
  const bad = await request(askPath(order.id), {
    method: "POST",
    token: buyerToken,
    body: { reason: "المقاس", kind: "gift" },
  });
  assert.equal(bad.payload?.error?.code, "INVALID_RETURN_KIND", JSON.stringify(bad.payload));
  const asked = await request(askPath(order.id), {
    method: "POST",
    token: buyerToken,
    body: { reason: "المقاس صغير", kind: "exchange" },
  });
  assert.equal(asked.status, 201, JSON.stringify(asked.payload));
  assert.equal(asked.payload.request.kind, "exchange");
  assert.equal(
    new Date(asked.payload.request.reversalDeadline).valueOf(),
    completion.createdAt.valueOf() + 10 * 86_400_000,
    "ق-315: the deadline is the store's window from delivery"
  );

  // 5. An exchange the shelf cannot cover stays open. 5 on the shelf, 2 sold → 3 left; take 2.
  await prisma.productVariant.update({ where: { id: variant.id }, data: { stockQuantity: 1 } });
  const short = await decide(asked.payload.request.id, { approve: true });
  assert.equal(short.payload?.error?.code, "EXCHANGE_STOCK_SHORT", JSON.stringify(short.payload));
  const stillOpen = await prisma.returnRequest.findUniqueOrThrow({
    where: { id: asked.payload.request.id },
  });
  assert.equal(stillOpen.status, "requested", "ق-315: a refused exchange leaves the request open");
  await prisma.productVariant.update({ where: { id: variant.id }, data: { stockQuantity: 5 } });

  // 4. Approving an exchange sends a new order at no price, and leaves the money alone.
  const approved = await decide(asked.payload.request.id, { approve: true });
  assert.equal(approved.status, 200, JSON.stringify(approved.payload));
  assert.equal(approved.payload.request.status, "approved");
  const exchangeId = approved.payload.request.exchangeOrderId;
  assert.ok(exchangeId, "ق-315: the replacement order is named on the request");
  const original = await prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id } });
  assert.equal(original.status, "completed", "ق-315: the delivered order stays delivered");
  assert.equal(
    await prisma.ledgerEntry.count({ where: { orderId: order.id } }),
    1,
    "ق-315: an exchange reverses no money"
  );
  const replacement = await prisma.storeOrder.findUniqueOrThrow({
    where: { id: exchangeId },
    include: { items: true, inventoryReservations: true },
  });
  assert.equal(replacement.source, "exchange");
  assert.equal(replacement.status, "new", "ق-315: it goes through delivery like any order");
  assert.equal(replacement.totalIqd, 0, "ق-315: at no price");
  assert.equal(replacement.deliveryFeeIqd, 0);
  assert.equal(replacement.customerId, buyer.id);
  assert.equal(replacement.shippingAddressLine1, "شارع 1");
  assert.deepEqual(
    replacement.items.map((item) => [item.variantId, item.quantity, item.unitPriceIqd]),
    [[variant.id, 2, 0]]
  );
  assert.deepEqual(
    replacement.inventoryReservations.map((row) => [row.variantId, row.quantity, row.status]),
    [[variant.id, 2, "active"]],
    "ق-315: the replacement's stock is held like any order's"
  );

  // 3 (again). No kind → refund, and a refund still returns the order.
  const second = await completedOrder(1);
  const plain = await request(askPath(second.id), {
    method: "POST",
    token: buyerToken,
    body: { reason: "لم يعجبني" },
  });
  assert.equal(plain.status, 201, JSON.stringify(plain.payload));
  assert.equal(plain.payload.request.kind, "refund");
  const refunded = await decide(plain.payload.request.id, { approve: true });
  assert.equal(refunded.status, 200, JSON.stringify(refunded.payload));
  assert.equal(refunded.payload.request.exchangeOrderId, null);
  assert.equal(
    (await prisma.storeOrder.findUniqueOrThrow({ where: { id: second.id } })).status,
    "returned"
  );

  // The merchant's queue shows the kind and the replacement.
  const queue = await request(`/merchant/stores/${store.slug}/returns`, { token });
  const row = queue.payload.requests.find((r) => r.id === asked.payload.request.id);
  assert.equal(row.kind, "exchange");
  assert.equal(row.exchangeOrder?.id, exchangeId);

  // 7. The money and the replacement never both go.
  const ask = async (id, kind) => {
    const answer = await request(askPath(id), {
      ...{ method: "POST", token: buyerToken, body: { reason: "المقاس", kind } },
    });
    assert.equal(answer.status, 201, JSON.stringify(answer.payload));
    return answer.payload.request.id;
  };
  const move = async (id, toStatus) => {
    const { version } = await prisma.storeOrder.findUniqueOrThrow({ where: { id } });
    return request(`/merchant/stores/${store.slug}/orders/${id}/status`, {
      ...{
        method: "POST",
        token,
        body: { toStatus, expectedVersion: version, returnReason: "wrong_size" },
      },
    });
  };
  const money = await ask(order.id, "refund");
  const early = await decide(money, { approve: true });
  assert.equal(early.status, 409, JSON.stringify(early.payload));
  assert.equal(early.payload.error.code, "REPLACEMENT_ON_ITS_WAY");
  assert.ok(early.payload.error.message.includes(replacement.orderNumber), "it names the order");
  const byHand = await move(order.id, "returned");
  assert.equal(
    byHand.payload.error?.code,
    "REPLACEMENT_ON_ITS_WAY",
    JSON.stringify(byHand.payload)
  );
  assert.equal(await prisma.ledgerEntry.count({ where: { orderId: order.id } }), 1);
  assert.equal(
    (await prisma.returnRequest.findUniqueOrThrow({ where: { id: money } })).status,
    "requested",
    "the request stays open"
  );
  assert.equal((await move(exchangeId, "cancelled")).status, 200);
  const now = await decide(money, { approve: true });
  assert.equal(now.status, 200, JSON.stringify(now.payload));
  assert.equal(await prisma.ledgerEntry.count({ where: { orderId: order.id } }), 2);
  const third = await completedOrder(1);
  const swap = await ask(third.id, "exchange");
  assert.equal((await move(third.id, "returned")).status, 200);
  const gone = await decide(swap, { approve: true });
  assert.equal(gone.payload?.error?.code, "ORDER_NOT_EXCHANGEABLE", JSON.stringify(gone.payload));

  console.log(JSON.stringify({ returnExchange: "ok", exchangeOrder: replacement.orderNumber }));
} finally {
  await new Promise((resolve) => server.close(resolve));
  await sql.end();
  await prisma.$disconnect();
}
