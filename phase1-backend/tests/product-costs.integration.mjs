/**
 * Ideas study ج-2 — the merchant's costs and the goods profit, end to end:
 *
 *   1. a variant has no cost until the merchant enters one; setting and clearing it works;
 *   2. THE COST IS PRIVATE: neither the merchant's own catalog payload nor the public storefront
 *      product carries it; a store employee without catalog.products.update is refused it, and
 *      the profit with it;
 *   3. a line sold copies the cost of that moment — editing the cost later leaves it alone, and a
 *      line sold while no cost was entered stays uncosted (never guessed);
 *   4. the profit counts completed orders only, online and counter apart, and reports the
 *      uncosted revenue beside the profit;
 *   5. walls: a variant of another product, a duplicate, a negative cost are refused.
 *
 * Run: pnpm product-costs:test
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startTestApi } from "./helpers/json-app.mjs";
import { ownStaffPassword } from "./helpers/own-staff-password.ts";

const testId = `pcost-${Date.now()}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "product-costs-test-secret-only-not-for-production"
);
const summary = {};
/** Any KEY naming a cost, at any depth (values are free text: a name may say «cost»). */
const COST_KEY = /"[^"]*cost[^"]*":/i;

try {
  const email = `${testId}@codiq.test`;
  const password = "ProductCostsPass!2026";
  const registered = await registerMerchantDirect({
    ownerName: "تاجر الكلفة",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    email,
    password,
    businessName: "متجر الكلفة والربح",
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const store = await prisma.store.create({
    data: {
      merchantId: registered.payload.account.id,
      name: "متجر الكلفة",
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
  const catalog = `/merchant/stores/${testId}/catalog/products`;
  const makeProduct = async (sku, priceIqd) => {
    const created = await request(catalog, {
      method: "POST",
      token,
      body: { sku, name: `منتج ${sku}`, priceIqd, stockQuantity: 50, isActive: true },
    });
    assert.equal(created.status, 201, JSON.stringify(created.payload));
    return created.payload.product;
  };
  const shirt = await makeProduct(`${testId}-SHIRT`, 10000);
  const mug = await makeProduct(`${testId}-MUG`, 3000);
  const costsOf = (product) => `${catalog}/${product.id}/costs`;
  const setCosts = (product, costs) =>
    request(costsOf(product), { method: "PUT", token, body: { costs } });

  // ── 1. no cost until entered; set; clear ─────────────────────────────────
  const empty = await request(costsOf(shirt), { token });
  assert.equal(empty.status, 200, JSON.stringify(empty.payload));
  assert.equal(empty.payload.variants.length, 1);
  const [shirtVariant] = empty.payload.variants;
  assert.equal(shirtVariant.costIqd, null, "nothing is assumed about a cost not entered");
  assert.equal(shirtVariant.priceIqd, 10000);
  const set = await setCosts(shirt, [{ variantId: shirtVariant.variantId, costIqd: 4000 }]);
  assert.equal(set.status, 200, JSON.stringify(set.payload));
  assert.equal(set.payload.variants[0].costIqd, 4000);
  const mugVariantId = (await request(costsOf(mug), { token })).payload.variants[0].variantId;

  // ── 2. private ───────────────────────────────────────────────────────────
  const own = await request(`${catalog}/${shirt.id}`, { token });
  assert.equal(own.status, 200, JSON.stringify(own.payload));
  assert.ok(!COST_KEY.test(JSON.stringify(own.payload)), "the catalog payload carries no cost");
  const shopper = await request(`/store/${testId}/products/${shirt.id}`);
  assert.equal(shopper.status, 200, JSON.stringify(shopper.payload));
  assert.ok(!COST_KEY.test(JSON.stringify(shopper.payload)), "a shopper never sees a cost");
  const staffEmail = `${testId}.staff@codiq.test`;
  const staffPassword = "pcost-staff-temp-pass";
  const hired = await request(`/merchant/stores/${testId}/team`, {
    method: "POST",
    token,
    body: {
      email: staffEmail,
      displayName: "موظف الطلبات",
      temporaryPassword: staffPassword,
      roleCode: "store_staff",
    },
  });
  assert.equal(hired.status, 201, JSON.stringify(hired.payload));
  await ownStaffPassword(base, testId, staffEmail, staffPassword);
  const staffToken = (
    await request(`/auth/staff/stores/${testId}/login`, {
      method: "POST",
      body: { email: staffEmail, password: staffPassword },
    })
  ).payload.accessToken;
  assert.ok(staffToken, "the employee signed in");
  for (const path of [costsOf(shirt), `/merchant/stores/${testId}/marketing/analytics/profit`]) {
    const refused = await request(path, { token: staffToken });
    assert.equal(refused.status, 403, `${path}: ${JSON.stringify(refused.payload)}`);
    assert.notEqual(refused.payload.error.code, "PASSWORD_CHANGE_REQUIRED");
  }

  // ── 3. the cost of the moment, copied onto each line ─────────────────────
  let orderSeq = 0;
  const sell = async (lines, { status = "completed", source = "storefront" } = {}) => {
    orderSeq += 1;
    const total = lines.reduce((sum, line) => sum + line.quantity * line.unitPriceIqd, 0);
    const order = await prisma.storeOrder.create({
      data: {
        storeId: store.id,
        orderNumber: `${testId}-${orderSeq}`,
        status,
        source,
        customerName: "زبون الربح",
        totalIqd: total,
        items: {
          create: lines.map((line) => ({
            productId: line.product.id,
            variantId: line.variantId,
            productName: line.product.name,
            quantity: line.quantity,
            unitPriceIqd: line.unitPriceIqd,
            lineTotalIqd: line.quantity * line.unitPriceIqd,
          })),
        },
      },
      include: { items: true },
    });
    return order.items;
  };
  const shirtLine = { product: shirt, variantId: shirtVariant.variantId, unitPriceIqd: 10000 };
  const mugLine = { product: mug, variantId: mugVariantId, unitPriceIqd: 3000 };
  const [first] = await sell([{ ...shirtLine, quantity: 2 }]);
  assert.equal(first.unitCostIqd, 4000, "the line keeps the cost of the moment it was sold");
  const [uncosted] = await sell([{ ...mugLine, quantity: 1 }]);
  assert.equal(uncosted.unitCostIqd, null, "no cost entered, none guessed");
  await setCosts(shirt, [{ variantId: shirtVariant.variantId, costIqd: 5000 }]);
  const firstAgain = await prisma.orderItem.findUniqueOrThrow({ where: { id: first.id } });
  assert.equal(firstAgain.unitCostIqd, 4000, "a later cost never rewrites a past line");
  const [later] = await sell([{ ...shirtLine, quantity: 1 }], { source: "pos" });
  assert.equal(later.unitCostIqd, 5000);
  // cancelled and returned orders earned nothing
  await sell([{ ...shirtLine, quantity: 5 }], { status: "cancelled" });
  await sell([{ ...shirtLine, quantity: 5 }], { status: "returned" });
  // clearing a cost: the next line is uncosted again
  const cleared = await setCosts(shirt, [{ variantId: shirtVariant.variantId, costIqd: null }]);
  assert.equal(cleared.status, 200, JSON.stringify(cleared.payload));
  assert.equal(cleared.payload.variants[0].costIqd, null);
  const [afterClear] = await sell([{ ...shirtLine, quantity: 1 }], { status: "processing" });
  assert.equal(afterClear.unitCostIqd, null);

  // ── 4. the profit ────────────────────────────────────────────────────────
  const profit = await request(`/merchant/stores/${testId}/marketing/analytics/profit`, {
    token,
  });
  assert.equal(profit.status, 200, JSON.stringify(profit.payload));
  assert.deepEqual(profit.payload.profit.online, {
    goodsIqd: 23000, // 2 × 10 000 + 3 000 — the cancelled, returned and open orders are out
    costedGoodsIqd: 20000,
    uncostedGoodsIqd: 3000,
    costIqd: 8000, // 2 × 4 000, the cost when they were sold
    profitIqd: 12000,
  });
  assert.deepEqual(profit.payload.profit.pos, {
    goodsIqd: 10000,
    costedGoodsIqd: 10000,
    uncostedGoodsIqd: 0,
    costIqd: 5000,
    profitIqd: 5000,
  });
  summary.profit = profit.payload.profit;

  // ── 5. walls ─────────────────────────────────────────────────────────────
  const foreign = await setCosts(shirt, [{ variantId: mugVariantId, costIqd: 100 }]);
  assert.equal(foreign.status, 404, "a variant of another product is not this product's");
  const twice = await setCosts(shirt, [
    { variantId: shirtVariant.variantId, costIqd: 100 },
    { variantId: shirtVariant.variantId, costIqd: 200 },
  ]);
  assert.equal(twice.status, 422, JSON.stringify(twice.payload));
  const negative = await setCosts(shirt, [{ variantId: shirtVariant.variantId, costIqd: -1 }]);
  assert.equal(negative.status, 422, JSON.stringify(negative.payload));
  const stranger = await request(
    `/merchant/stores/${testId}/catalog/products/00000000-0000-4000-8000-000000000000/costs`,
    { token }
  );
  assert.equal(stranger.status, 404, JSON.stringify(stranger.payload));

  console.log(JSON.stringify({ suite: "product-costs", status: "passed", summary }, null, 2));
} finally {
  server.close();
  await prisma.$disconnect();
}
