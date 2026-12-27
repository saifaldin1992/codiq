/**
 * Ideas study س-5 — «حجزه 37 · بقي 13»: a cap on a pre-order product.
 *
 *   1. the merchant sets the cap with the product's market fields; a cap on a product that is not
 *      a pre-order is refused, and so is a cap below one. ق-541: a pre-order is not saved without
 *      one, and one saved before that rule is asked for it at its next save;
 *   2. checkout takes units up to the cap and refuses the line past it, naming what is left
 *      (PREORDER_CAP_REACHED) — the stock rule never applied to a pre-order, this does;
 *   3. a cancelled order holds nothing, so cancelling frees its units for the next shopper;
 *   4. the market product page says how many are booked and how many are left;
 *   5. a manual order obeys it too, unless the merchant goes past it on purpose;
 *   6. ق-541: with one unit left of twenty-six, of two shoppers paying at the same moment one is
 *      booked and one is refused, whether they asked for the same option or for two of them.
 *
 * Run: pnpm preorder-cap:test
 */
import assert from "node:assert/strict";
import { PREORDER_FIELDS, pictureIn } from "./helpers/market-fields.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { storefrontBuyer } from "./helpers/storefront-buyer.mjs";

const testId = `pcap-${Date.now()}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "preorder-cap-test-secret-only-not-for-production"
);

try {
  const {
    id: storeId,
    slug,
    token,
  } = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    password: "PreorderCapPass!2026",
  });
  await prisma.store.update({
    where: { id: storeId },
    data: { marketStatus: "listed", marketStatusAt: new Date(), marketListedAt: new Date() },
  });
  await prisma.deliveryRate.create({
    data: { storeId, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const product = await prisma.product.create({
    data: {
      storeId,
      images: pictureIn(storeId),
      sku: `${testId}-P`,
      name: "ساعة قادمة",
      priceIqd: 7000,
      isActive: true,
    },
  });
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id, isDefault: true },
  });

  // 1. the cap travels with the market fields.
  const fieldsPath = `/merchant/stores/${slug}/market-catalog/products/${product.id}`;
  const notPreorder = await request(fieldsPath, {
    method: "PUT",
    token,
    body: { ...PREORDER_FIELDS, isPreorder: false, preorderCap: 3 },
  });
  assert.equal(notPreorder.status, 422, "a cap belongs to a pre-order only");
  const zero = await request(fieldsPath, {
    method: "PUT",
    token,
    body: { ...PREORDER_FIELDS, preorderCap: 0 },
  });
  assert.equal(zero.status, 422, "a cap of zero is refused");
  const write = (body) => request(fieldsPath, { method: "PUT", token, body });
  const older = { ...PREORDER_FIELDS, preorderCap: undefined }; // left out of what is sent
  const capless = [await write({ ...PREORDER_FIELDS, preorderCap: null }), await write(older)];
  // One from before the rule.
  await prisma.product.update({ where: { id: product.id }, data: { isPreorder: true } });
  capless.push(await write(older));
  assert.deepEqual(
    capless.map((answer) => [answer.status, answer.payload.error?.code]),
    Array.from({ length: 3 }, () => [422, "PREORDER_CAP_REQUIRED"]),
    "a pre-order has a cap"
  );
  const saved = await request(fieldsPath, {
    method: "PUT",
    token,
    body: { ...PREORDER_FIELDS, preorderCap: 3 },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  assert.equal(saved.payload.product.preorderCap, 3);
  assert.equal((await write(older)).payload.product.preorderCap, 3, "left out, it stays");

  // A shopper of the store, with an address; a refused checkout leaves its lines in the cart.
  const buyer = storefrontBuyer({
    request,
    prisma,
    base,
    slug,
    testId,
    password: "PreorderShopper!2026",
  });
  const { shopper, pay } = buyer;
  const add = (who, quantity) => buyer.add(who, product.id, variant.id, quantity);

  // 2. two units fit, two more do not — one is left, and the refusal says so.
  const first = await shopper(1);
  await add(first, 2);
  const placed = await pay(first);
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  const second = await shopper(2);
  await add(second, 2);
  const refused = await pay(second);
  assert.equal(refused.status, 422, JSON.stringify(refused.payload));
  assert.equal(refused.payload.error.code, "PREORDER_CAP_REACHED");
  assert.equal(refused.payload.error.lines[0].available, 1, "one unit is left");

  // 4. the market page counts the booking.
  const page = await request(`/market/products/${product.id}`);
  assert.equal(page.status, 200, JSON.stringify(page.payload));
  assert.deepEqual(page.payload.product.preorder.room, { cap: 3, booked: 2, left: 1 });

  // 3. cancelling the first order frees its two units: the second shopper's two now fit.
  const orderId = placed.payload.order?.id ?? placed.payload.orderId;
  assert.ok(orderId, JSON.stringify(placed.payload));
  await prisma.storeOrder.update({ where: { id: orderId }, data: { status: "cancelled" } });
  const after = await pay(second);
  assert.equal(after.status, 201, JSON.stringify(after.payload));

  // 5. ق-319: the merchant's manual order obeys the cap too, unless he overrides it on purpose —
  // and the override is written on the order. Two are booked, one is left; he asks for two.
  const manual = (over, key) =>
    request(`/merchant/stores/${slug}/manual-orders`, {
      method: "POST",
      token,
      body: {
        idempotencyKey: `${testId}-${key}`,
        customer: { fullName: "زبون الهاتف", phone: `0790${String(Date.now()).slice(-7)}` },
        fulfilment: "pickup",
        items: [{ variantId: variant.id, quantity: 2 }],
        ...(over ? { overPreorderCap: true } : {}),
      },
    });
  const held = await manual(false, "manual-1");
  assert.equal(held.status, 422, JSON.stringify(held.payload));
  assert.equal(held.payload.error.code, "PREORDER_CAP_REACHED");
  assert.equal(held.payload.error.lines[0].available, 1, "he is told what is left");
  const forced = await manual(true, "manual-2");
  assert.equal(forced.status, 201, JSON.stringify(forced.payload));
  const created = await prisma.orderStatusEvent.findFirstOrThrow({
    where: { orderId: forced.payload.order.id, toStatus: "new" },
  });
  assert.match(created.note ?? "", /تجاوز سقف الحجز/, "the override is on the order");

  // 6. the last unit, asked for twice at once.
  const lastUnit = async (tag, options) => {
    const { id } = await prisma.product.create({
      data: {
        storeId,
        images: pictureIn(storeId),
        sku: `${testId}-${tag}`,
        name: `حجز ${tag}`,
        priceIqd: 7000,
      },
    });
    await prisma.product.update({ where: { id }, data: { isPreorder: true, preorderCap: 26 } });
    const { id: first } = await prisma.productVariant.findFirstOrThrow({
      where: { productId: id, isDefault: true },
    });
    const ids = [first, first];
    if (options === 2) {
      const data = {
        storeId,
        productId: id,
        sku: `${testId}-${tag}-2`,
        name: "كبير",
        priceIqd: 7000,
      };
      ids[1] = (await prisma.productVariant.create({ data })).id;
    }
    const taken = await request(`/merchant/stores/${slug}/manual-orders`, {
      method: "POST",
      token,
      body: {
        idempotencyKey: `${testId}-${tag}-25`,
        customer: { fullName: "زبون الجملة", phone: `0790${String(Date.now()).slice(-7)}` },
        fulfilment: "pickup",
        items: [{ variantId: first, quantity: 25 }],
      },
    });
    assert.equal(taken.status, 201, JSON.stringify(taken.payload));
    const pair = [await shopper(10 * options), await shopper(10 * options + 1)];
    for (const [at, who] of pair.entries()) await buyer.add(who, id, ids[at], 1);
    const answers = await Promise.all(pair.map((who) => pay(who)));
    assert.deepEqual(
      answers.map((answer) => answer.payload.error?.code ?? answer.status).sort(),
      [201, "PREORDER_CAP_REACHED"],
      JSON.stringify(answers.map((answer) => answer.payload))
    );
    const { _sum } = await prisma.orderItem.aggregate({
      where: { productId: id },
      _sum: { quantity: true },
    });
    assert.equal(_sum.quantity, 26, "the twenty-seventh is never booked");
  };
  await lastUnit("one", 1);
  await lastUnit("two", 2);

  console.log(
    "pre-order cap: set, enforced at checkout and on manual orders, freed, shown — passed"
  );
} finally {
  server.close();
  await prisma.$disconnect();
}
