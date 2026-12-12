/**
 * Ideas study ع-2 — the orders list's filters and its status-tab counts, on orders with known
 * attributes:
 *
 *   governorate, payment method, payment status, channel (store / market / counter), courier
 *   (any letter case), product and variant each narrow the list; the search box finds an order by
 *   its waybill — on the order or on a re-sent shipment; an unknown filter value is refused (422)
 *   instead of being ignored; the tab counts follow every filter on screen except the status, and
 *   the courier choices are the couriers the store has used.
 *
 * Run: pnpm order-board:test
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `oboard-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "order-board-test-secret-only-not-for-production"
);

try {
  const email = `${testId}@codiq.test`;
  const password = "OrderBoardPass!2026";
  const registered = await registerMerchantDirect({
    ownerName: "تاجر الطلبات",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    email,
    password,
    businessName: "متجر الطلبات",
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const store = await prisma.store.create({
    data: {
      merchantId: registered.payload.account.id,
      name: "متجر الطلبات",
      slug: testId,
      defaultSubdomain: testId,
    },
  });
  const login = await request("/auth/merchant/login", {
    method: "POST",
    body: { identifier: email, password },
  });
  assert.equal(login.status, 200, JSON.stringify(login.payload));
  const token = login.payload.accessToken;

  const productOf = async (sku) => {
    const product = await prisma.product.create({
      data: { storeId: store.id, sku, name: sku, priceIqd: 5000, isActive: true },
    });
    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { productId: product.id, isDefault: true },
    });
    return { product, variant };
  };
  const shirt = await productOf(`${testId}-SHIRT`);
  const cap = await productOf(`${testId}-CAP`);

  let seq = 0;
  const order = async (fields, line) => {
    seq += 1;
    return prisma.storeOrder.create({
      data: {
        storeId: store.id,
        orderNumber: `${testId}-${seq}`,
        customerName: "زبون",
        totalIqd: 5000,
        source: "storefront",
        ...fields,
        ...(line
          ? {
              items: {
                create: {
                  productId: line.product.id,
                  variantId: line.variant.id,
                  productName: "سطر",
                  quantity: 1,
                  unitPriceIqd: 5000,
                  lineTotalIqd: 5000,
                },
              },
            }
          : {}),
      },
    });
  };
  const o1 = await order(
    {
      status: "new",
      shippingGovernorate: "Baghdad",
      paymentMethodCode: "cod",
      courierName: "Aramex",
      trackingNumber: `${testId}-TRK-1`,
    },
    shirt
  );
  const o2 = await order(
    {
      status: "completed",
      shippingGovernorate: "Basra",
      paymentMethodCode: "market_card",
      paymentStatus: "paid",
      viaMarket: true,
      courierName: "Prime",
    },
    cap
  );
  const o3 = await order({
    status: "completed",
    paymentMethodCode: "cash",
    paymentStatus: "paid",
    source: "pos",
  });
  const o4 = await order(
    { status: "processing", shippingGovernorate: "Basra", paymentMethodCode: "cod" },
    shirt
  );
  // the parcel was re-sent under a new waybill: the number lives on the second shipment only
  await prisma.shipment.create({
    data: {
      storeId: store.id,
      orderId: o4.id,
      sequence: 2,
      status: "pending",
      trackingNumber: `${testId}-RESEND`,
    },
  });

  const list = async (params) => {
    const answer = await request(
      `/merchant/stores/${testId}/orders?${new URLSearchParams(params).toString()}`,
      { token }
    );
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload.orders.map((row) => row.id).sort();
  };
  const ids = (...orders) => orders.map((row) => row.id).sort();

  assert.deepEqual(await list({}), ids(o1, o2, o3, o4));
  assert.deepEqual(await list({ governorate: "Basra" }), ids(o2, o4));
  assert.deepEqual(await list({ paymentMethod: "cod" }), ids(o1, o4));
  assert.deepEqual(await list({ paymentStatus: "paid" }), ids(o2, o3));
  assert.deepEqual(await list({ channel: "market" }), ids(o2));
  assert.deepEqual(await list({ channel: "pos" }), ids(o3));
  assert.deepEqual(await list({ channel: "store" }), ids(o1, o4));
  assert.deepEqual(await list({ courier: "ARAMEX" }), ids(o1), "courier ignores letter case");
  assert.deepEqual(await list({ productId: shirt.product.id }), ids(o1, o4));
  assert.deepEqual(await list({ variantId: cap.variant.id }), ids(o2));
  assert.deepEqual(
    await list({ governorate: "Basra", productId: shirt.product.id }),
    ids(o4),
    "filters combine"
  );
  assert.deepEqual(await list({ q: `${testId}-TRK-1` }), ids(o1), "waybill on the order");
  assert.deepEqual(await list({ q: `${testId}-RESEND` }), ids(o4), "waybill on a re-send");

  for (const [field, value] of [
    ["governorate", "Atlantis"],
    ["paymentMethod", "bitcoin"],
    ["paymentStatus", "maybe"],
    ["channel", "fax"],
    ["productId", "not-a-uuid"],
  ]) {
    const refused = await request(`/merchant/stores/${testId}/orders?${field}=${value}`, {
      token,
    });
    assert.equal(refused.status, 422, `${field}=${value}: ${JSON.stringify(refused.payload)}`);
    assert.equal(refused.payload.error?.code ?? refused.payload.code, "INVALID_ORDER_FILTER");
  }

  const board = async (params) => {
    const answer = await request(
      `/merchant/stores/${testId}/order-status-counts?${new URLSearchParams(params).toString()}`,
      { token }
    );
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload;
  };
  const all = await board({});
  assert.equal(all.total, 4);
  assert.equal(all.counts.completed, 2);
  assert.equal(all.counts.new, 1);
  assert.equal(all.counts.processing, 1);
  assert.equal(all.counts.cancelled, 0, "every status is present, zero included");
  assert.deepEqual(all.couriers, ["Aramex", "Prime"]);

  const basra = await board({ governorate: "Basra", status: "completed" });
  assert.equal(basra.total, 2, "the status on screen does not narrow the tab counts");
  assert.equal(basra.counts.completed, 1);
  assert.equal(basra.counts.processing, 1);
  assert.equal(basra.counts.new, 0);

  const refused = await request(`/merchant/stores/${testId}/order-status-counts?channel=fax`, {
    token,
  });
  assert.equal(refused.status, 422, JSON.stringify(refused.payload));

  console.log(JSON.stringify({ suite: "order-board", status: "passed", counts: all.counts }));
} finally {
  server.close();
  await prisma.$disconnect();
}
