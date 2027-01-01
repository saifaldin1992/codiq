/**
 * Marketplace M6 — after the order. Over HTTP, with real orders through the
 * store's own checkout and the store's own status screen.
 *
 *   1. Cancel with a reason while the store has not started; refused after; the
 *      reason recorded and shown; another shopper's order is a 404.
 *   2. The receipt code: the shopper sees four digits once the store accepts;
 *      the store's own order payload and market view never carry them.
 *   3. Delivery stages the store reports while the order is out, shown to the
 *      shopper; refused for a pick-up.
 *   4. Hand-over: a wrong code counts down; the right one completes the order
 *      through the state machine; the code is then spent. Five wrong codes lock it.
 *   5. A pick-up handed over straight from «قيد التجهيز».
 *   6. Rating: store, delivery, tags, a note and per-product stars (into the
 *      product reviews); a product not on the order refused; «بانتظار تقييمك»
 *      and «تقييماتي»; the store sees it; closed after the window.
 *   7. Return: asked with a reason, withdrawn, asked again, approved by the
 *      store through its own returns screen — the order is returned and the
 *      shopper sees the answer.
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { pictureIn } from "./helpers/market-fields.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const { registerTestShopper, addHomeAddress } = await import("./helpers/market-shopper.mjs");

const testId = `m6${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const summary = {};

function client(bearer) {
  const jar = new Map();
  return {
    async request(path, { method = "GET", body, headers = {} } = {}) {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: {
          ...(body ? { "content-type": "application/json" } : {}),
          origin: base,
          ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
          ...(jar.size
            ? { cookie: [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ") }
            : {}),
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      for (const line of response.headers.getSetCookie?.() ?? []) {
        const [pair] = line.split(";");
        const eq = pair.indexOf("=");
        jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1));
      }
      return { status: response.status, payload: await response.json().catch(() => null) };
    },
  };
}
async function signIn(phone) {
  const shopper = client();
  const verified = await registerTestShopper(shopper.request, prisma, phone);
  return { shopper, id: verified.shopper.id };
}

const created = { stores: [] };
try {
  // ── fixtures ─────────────────────────────────────────────────────────────
  const phone = `+96477${digits}4`.slice(0, 14);
  const password = "MarketOrders!2026Strong";
  const merchantReg = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر",
    phone: `+96475${digits}6`.slice(0, 14),
    email: `${testId}@codiq.test`,
    password,
  });
  assert.equal(merchantReg.status, 201, JSON.stringify(merchantReg.payload));
  const A = await prisma.store.create({
    data: {
      merchantId: merchantReg.payload.account.id,
      name: `سوق ${testId}`,
      slug: `${testId}-a`,
      defaultSubdomain: `${testId}-a`,
      latitude: 33.3,
      longitude: 44.4,
      pickupEnabled: true,
      marketStatus: "listed",
      marketStatusAt: new Date(),
      marketListedAt: new Date(),
    },
  });
  created.stores.push(A.id);
  await prisma.deliveryRate.create({
    data: { storeId: A.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const product = (data) =>
    prisma.product.create({
      data: {
        storeId: A.id,
        images: pictureIn(A.id),
        sku: `${testId}-${Math.random().toString(36).slice(2, 8)}`,
        stockQuantity: 50,
        ...data,
      },
    });
  const perfume = await product({ name: "عطر", priceIqd: 10000 });
  const watch = await product({ name: "ساعة", priceIqd: 30000 });
  const other = await product({ name: "شيء آخر", priceIqd: 1000 });

  const variantOf = (productId) => prisma.productVariant.findFirstOrThrow({ where: { productId } });
  const { shopper } = await signIn(phone);
  const home = await addHomeAddress(shopper.request, prisma, phone);
  let seq = 0;
  async function buy(items, fulfilment = "delivery") {
    for (const [productId, quantity] of items)
      await shopper.request("/market/cart/items", {
        method: "POST",
        body: { productId, quantity },
      });
    const placed = await shopper.request(`/market/checkout/${A.slug}`, {
      method: "POST",
      body: { addressId: home.id, fulfilment },
      headers: { "idempotency-key": `${testId}-order-${++seq}-idempotency` },
    });
    assert.equal(placed.status, 201, JSON.stringify(placed.payload));
    return placed.payload.order.id;
  }
  const login = await client().request("/auth/merchant/login", {
    method: "POST",
    body: { identifier: `${testId}@codiq.test`, password },
  });
  const merchant = client(login.payload.accessToken);
  const m = (path) => `/merchant/stores/${A.slug}/orders/${path}`;
  async function moveTo(orderId, ...statuses) {
    for (const toStatus of statuses) {
      const { version } = await prisma.storeOrder.findUniqueOrThrow({
        where: { id: orderId },
        select: { version: true },
      });
      const moved = await merchant.request(m(`${orderId}/status`), {
        method: "POST",
        body: { toStatus, expectedVersion: version },
      });
      assert.equal(moved.status, 200, JSON.stringify(moved.payload));
    }
  }
  const view = async (orderId) => (await shopper.request(`/market/orders/${orderId}`)).payload;
  const options = (await client().request("/market/after-sales/options")).payload;
  assert.ok(
    options.cancelReasons.length >= 5 &&
      options.returnReasons.length >= 5 &&
      options.ratingTags.length >= 5
  );

  // ── 1. cancel ────────────────────────────────────────────────────────────
  const toCancel = await buy([[perfume.id, 1]]);
  assert.equal((await view(toCancel)).afterSales.canCancel, true);
  const stranger = await signIn(`+96479${digits}8`.slice(0, 14));
  assert.equal(
    (
      await stranger.shopper.request(`/market/orders/${toCancel}/cancel`, {
        method: "POST",
        body: { reasonCode: "changed_mind" },
      })
    ).status,
    404,
    "not his order"
  );
  assert.equal(
    (
      await shopper.request(`/market/orders/${toCancel}/cancel`, {
        method: "POST",
        body: { reasonCode: "because" },
      })
    ).status,
    422,
    "only listed reasons"
  );
  const cancelled = await shopper.request(`/market/orders/${toCancel}/cancel`, {
    method: "POST",
    body: { reasonCode: "found_better_price", details: "أرخص في مكان آخر" },
  });
  assert.equal(cancelled.status, 200, JSON.stringify(cancelled.payload));
  assert.equal(cancelled.payload.order.status, "cancelled");
  const afterCancel = await view(toCancel);
  assert.deepEqual(
    [
      afterCancel.order.status,
      afterCancel.afterSales.cancelReason,
      afterCancel.afterSales.canCancel,
    ],
    ["cancelled", "وجدت سعراً أفضل", false]
  );
  const event = await prisma.orderStatusEvent.findFirstOrThrow({
    where: { orderId: toCancel, toStatus: "cancelled" },
  });
  assert.match(
    event.note,
    /وجدت سعراً أفضل — أرخص/,
    "the store reads the reason on the order's history"
  );
  assert.equal(
    (await merchant.request(m(`${toCancel}/market`))).payload.cancelReason,
    "وجدت سعراً أفضل"
  );
  const accepted = await buy([[perfume.id, 1]]);
  await moveTo(accepted, "processing");
  assert.equal(
    (
      await shopper.request(`/market/orders/${accepted}/cancel`, {
        method: "POST",
        body: { reasonCode: "changed_mind" },
      })
    ).payload.error.code,
    "ORDER_NOT_CANCELLABLE",
    "the store started: too late"
  );
  summary.cancel = true;

  // ── 2. the receipt code ──────────────────────────────────────────────────
  const delivered = await buy([
    [perfume.id, 2],
    [watch.id, 1],
  ]);
  assert.equal(
    (await view(delivered)).afterSales.handoverCode,
    null,
    "no code before the store accepts"
  );
  await moveTo(delivered, "processing", "preparation");
  const code = (await view(delivered)).afterSales.handoverCode;
  assert.match(code, /^[0-9]{4}$/);
  const merchantOrder = await merchant.request(m(delivered));
  assert.equal(merchantOrder.status, 200);
  const merchantJson = JSON.stringify(merchantOrder.payload);
  assert.ok(!/handover/i.test(merchantJson), "the store's order payload carries no hand-over code");
  const marketView = (await merchant.request(m(`${delivered}/market`))).payload;
  assert.deepEqual(marketView.handover, { used: false, attemptsLeft: 5 });
  assert.ok(!JSON.stringify(marketView).includes(`"${code}"`), "nor does the store's market view");
  summary.code = true;

  // ── 2b. ق-350: another store cannot reach this order through its own path ───
  // Every store-side call reads the order with (id, storeId); dropping the store passed every suite.
  const otherPassword = "MarketOrdersOther!2026Strong";
  const otherReg = await registerMerchantDirect({
    ownerName: "تاجر آخر",
    businessName: "متجر آخر",
    phone: `+96476${digits}7`.slice(0, 14),
    email: `${testId}.other@codiq.test`,
    password: otherPassword,
  });
  assert.equal(otherReg.status, 201, JSON.stringify(otherReg.payload));
  const B = await prisma.store.create({
    data: {
      merchantId: otherReg.payload.account.id,
      name: `سوق آخر ${testId}`,
      slug: `${testId}-b`,
      defaultSubdomain: `${testId}-b`,
    },
  });
  created.stores.push(B.id);
  const otherLogin = await client().request("/auth/merchant/login", {
    method: "POST",
    body: { identifier: `${testId}.other@codiq.test`, password: otherPassword },
  });
  const intruder = client(otherLogin.payload.accessToken);
  const viaB = (path) => `/merchant/stores/${B.slug}/orders/${delivered}/${path}`;
  assert.equal((await intruder.request(viaB("market"))).status, 404, "B cannot read A's order");
  const stageViaB = await intruder.request(viaB("delivery-stage"), {
    method: "PUT",
    body: { stage: "at_warehouse" },
  });
  assert.equal(stageViaB.status, 404, "B cannot move A's order");
  const guessViaB = await intruder.request(viaB("handover"), {
    method: "POST",
    body: { code: "0000" },
  });
  assert.equal(guessViaB.status, 404, "B cannot spend A's hand-over attempts");
  assert.deepEqual(
    (await merchant.request(m(`${delivered}/market`))).payload.handover,
    { used: false, attemptsLeft: 5 },
    "A's order is untouched"
  );
  summary.otherStore = true;

  // ── 3. delivery stages ───────────────────────────────────────────────────
  assert.equal(
    (
      await merchant.request(m(`${delivered}/delivery-stage`), {
        method: "PUT",
        body: { stage: "at_warehouse" },
      })
    ).status,
    200
  );
  assert.equal((await view(delivered)).afterSales.deliveryStage, null, "shown only once it is out");
  await moveTo(delivered, "out_for_delivery");
  assert.equal(
    (
      await merchant.request(m(`${delivered}/delivery-stage`), {
        method: "PUT",
        body: { stage: "with_courier" },
      })
    ).payload.deliveryStage,
    "with_courier"
  );
  assert.equal((await view(delivered)).afterSales.deliveryStage.label, "مع المندوب");
  assert.equal(
    (
      await merchant.request(m(`${delivered}/delivery-stage`), {
        method: "PUT",
        body: { stage: "teleported" },
      })
    ).status,
    422
  );
  summary.stages = true;

  // ── 4. hand-over ─────────────────────────────────────────────────────────
  const wrong = code === "0000" ? "1111" : "0000";
  const miss = await merchant.request(m(`${delivered}/handover`), {
    method: "POST",
    body: { code: wrong },
  });
  assert.equal(miss.payload.error.code, "HANDOVER_CODE_WRONG");
  assert.match(miss.payload.error.message, /4/);
  // ق-300: the market brought this order, so it pays the MARKET's rate — not its plan's, which
  // a store's own order pays (zero since ق-300). A rate no plan carries proves which one booked.
  const rateKey = "market.commission_bps";
  const rateBefore = await prisma.platformSetting.findUnique({ where: { key: rateKey } });
  // The owner sets it on his plans screen; nobody else may, and a typo past 30% is refused.
  const ownerEmail = `${testId}.owner@codiq.test`;
  await client().request("/auth/platform/register", {
    method: "POST",
    body: { email: ownerEmail, password: "OwnerPass123!Strong", displayName: "مالك" },
  });
  const owner = client(
    (
      await client().request("/auth/platform/login", {
        method: "POST",
        body: { email: ownerEmail, password: "OwnerPass123!Strong" },
      })
    ).payload.accessToken
  );
  const rate = (who, commissionBps) =>
    who.request("/platform/market/commission", { method: "PUT", body: { commissionBps } });
  assert.ok([401, 403].includes((await rate(merchant, 0)).status), "a merchant may not set it");
  assert.equal((await rate(owner, 3500)).status, 422, "past 30% is refused");
  const setRate = await rate(owner, 450);
  assert.equal(setRate.status, 200, JSON.stringify(setRate.payload));
  assert.equal(
    (await owner.request("/platform/market/commission")).payload.commissionBps,
    450,
    "the owner reads back what he set"
  );
  assert.ok(
    await prisma.platformAuditEvent.findFirst({
      where: { action: "setting_changed", entityLabel: "عمولة السوق", actorKind: "platform_owner" },
      orderBy: { createdAt: "desc" },
    }),
    "the change is in the platform audit log"
  );
  const hit = await merchant.request(m(`${delivered}/handover`), {
    method: "POST",
    body: { code },
  });
  if (rateBefore)
    await prisma.platformSetting.update({
      where: { key: rateKey },
      data: { value: rateBefore.value },
    });
  else await prisma.platformSetting.delete({ where: { key: rateKey } });
  assert.equal(hit.status, 200, JSON.stringify(hit.payload));
  assert.equal(hit.payload.order.status, "completed");
  const booked = await prisma.ledgerEntry.findFirst({
    where: { orderId: delivered, entryType: "order_completed" },
  });
  assert.ok(booked, "completed through the state machine: the ledger booked it");
  assert.equal(booked.commissionBps, 450, "a market order pays the market's commission (ق-300)");
  assert.equal(
    (await prisma.storeOrder.findUniqueOrThrow({ where: { id: delivered } })).viaMarket,
    true,
    "the market's checkout stamps its order"
  );
  assert.equal(booked.commissionIqd, Math.round((booked.subtotalIqd * 450) / 10000));
  assert.equal(
    (await merchant.request(m(`${delivered}/handover`), { method: "POST", body: { code } })).payload
      .error.code,
    "HANDOVER_ALREADY_USED"
  );
  const afterHandover = await view(delivered);
  assert.deepEqual(
    [
      afterHandover.afterSales.handoverCode,
      afterHandover.afterSales.deliveryStage,
      afterHandover.afterSales.canRate,
      afterHandover.afterSales.canReturn,
    ],
    [null, null, true, true]
  );
  const locked = await buy([[perfume.id, 1]]);
  await moveTo(locked, "processing", "preparation", "out_for_delivery");
  const lockedCode = (await view(locked)).afterSales.handoverCode;
  const bad = lockedCode === "9999" ? "8888" : "9999";
  for (let i = 0; i < 5; i += 1)
    await merchant.request(m(`${locked}/handover`), { method: "POST", body: { code: bad } });
  assert.equal(
    (
      await merchant.request(m(`${locked}/handover`), {
        method: "POST",
        body: { code: lockedCode },
      })
    ).payload.error.code,
    "HANDOVER_LOCKED",
    "five wrong codes lock it"
  );
  assert.equal(
    (await view(locked)).afterSales.handoverCode,
    null,
    "and the shopper no longer shows a dead code"
  );
  // Review batch 6, ت-٣: the lock counted failures AFTER the comparison, so guesses sent in
  // parallel all read «0 failures» and were all compared — 10,000 codes are a short burst away.
  // Now each guess first takes one of the five attempts; the rest are refused unread.
  const burst = await buy([[perfume.id, 1]]);
  await moveTo(burst, "processing", "preparation", "out_for_delivery");
  const burstCode = (await view(burst)).afterSales.handoverCode;
  const guesses = Array.from({ length: 30 }, (_, index) => String(index).padStart(4, "0")).filter(
    (guess) => guess !== burstCode
  );
  const replies = await Promise.all(
    guesses.map((code) =>
      merchant.request(m(`${burst}/handover`), { method: "POST", body: { code } })
    )
  );
  const compared = replies.filter((reply) => reply.payload?.error?.code === "HANDOVER_CODE_WRONG");
  assert.ok(
    compared.length <= 5,
    `at most five guesses are ever compared · ${compared.length} of ${guesses.length}`
  );
  summary.handover = true;

  // ── 5. pick-up ───────────────────────────────────────────────────────────
  const pickup = await buy([[watch.id, 1]], "pickup");
  await moveTo(pickup, "processing", "preparation");
  assert.equal(
    (
      await merchant.request(m(`${pickup}/delivery-stage`), {
        method: "PUT",
        body: { stage: "with_courier" },
      })
    ).payload.error.code,
    "DELIVERY_STAGE_NOT_APPLICABLE"
  );
  // an order whose shopper left an email, at a store that sends notices — the one kind that is
  // told about a courier
  await prisma.notificationSettings.upsert({
    where: { storeId: A.id },
    create: { storeId: A.id, isEnabled: true },
    update: { isEnabled: true },
  });
  await prisma.storeOrder.update({
    where: { id: pickup },
    data: { customerEmail: `${testId}.pickup@codiq.test` },
  });
  const pickupCode = (await view(pickup)).afterSales.handoverCode;
  const handed = await merchant.request(m(`${pickup}/handover`), {
    method: "POST",
    body: { code: pickupCode },
  });
  assert.equal(handed.payload.order.status, "completed", JSON.stringify(handed.payload));
  // platform review 3: collected at the counter — no «the courier is on the way» for him
  assert.equal(
    await prisma.notificationOutbox.count({
      where: { orderId: pickup, eventType: "order.courier_dispatched" },
    }),
    0
  );
  summary.pickup = true;

  // ── 6. rating ────────────────────────────────────────────────────────────
  const pending = (await shopper.request("/market/ratings/pending")).payload.orders.map(
    (row) => row.id
  );
  assert.deepEqual(
    pending.sort(),
    [delivered, pickup].sort(),
    "both delivered orders wait for stars"
  );
  assert.equal(
    (
      await shopper.request(`/market/orders/${accepted}/rating`, {
        method: "PUT",
        body: { storeStars: 5 },
      })
    ).payload.error.code,
    "ORDER_NOT_RATABLE"
  );
  assert.equal(
    (
      await shopper.request(`/market/orders/${delivered}/rating`, {
        method: "PUT",
        body: { storeStars: 5, products: [{ productId: other.id, stars: 5 }] },
      })
    ).payload.error.code,
    "PRODUCT_NOT_ON_ORDER"
  );
  const rated = await shopper.request(`/market/orders/${delivered}/rating`, {
    method: "PUT",
    body: {
      storeStars: 4,
      deliveryStars: 5,
      tags: ["fast_delivery", "good_packaging", "fast_delivery"],
      note: "ممتاز",
      products: [
        { productId: perfume.id, stars: 5, body: "رائحة جميلة" },
        { productId: watch.id, stars: 3 },
      ],
    },
  });
  assert.equal(rated.status, 200, JSON.stringify(rated.payload));
  assert.deepEqual(rated.payload.rating.tagLabels, ["توصيل سريع", "تغليف ممتاز"]);
  const reviews = await prisma.productReview.findMany({
    where: { storeId: A.id },
    orderBy: { rating: "desc" },
  });
  assert.deepEqual(
    reviews.map((review) => [review.productId, review.rating]),
    [
      [perfume.id, 5],
      [watch.id, 3],
    ],
    "product stars become the products' reviews"
  );
  const pickupRated = await shopper.request(`/market/orders/${pickup}/rating`, {
    method: "PUT",
    body: { storeStars: 5, deliveryStars: 1 },
  });
  assert.equal(pickupRated.payload.rating.deliveryStars, null, "no courier to rate on a pick-up");
  const again = await shopper.request(`/market/orders/${delivered}/rating`, {
    method: "PUT",
    body: { storeStars: 5, deliveryStars: 5, tags: [] },
  });
  assert.equal(again.payload.rating.storeStars, 5, "editable");
  assert.equal(await prisma.orderRating.count({ where: { orderId: delivered } }), 1);
  assert.deepEqual((await shopper.request("/market/ratings/pending")).payload.orders, []);
  // س-2: the tags as shares of the store's ratings — silent under three ratings.
  const summaryPath = `/market/stores/${A.slug}/rating-summary`;
  const fewRatings = (await shopper.request(summaryPath)).payload;
  assert.deepEqual(
    fewRatings,
    { storeSlug: A.slug, ratings: 2, praise: [], complaints: [] },
    "two is not a statistic"
  );
  await prisma.orderRating.update({
    where: { orderId: delivered },
    data: { tags: ["fast_delivery", "late_delivery"] },
  });
  await prisma.orderRating.update({
    where: { orderId: pickup },
    data: { tags: ["fast_delivery"] },
  });
  const { summarizeRatingTags } = await import("../src/modules/market-stores/rating-summary.ts");
  const counted = await prisma.$queryRaw`SELECT tag, count(DISTINCT r.id)::int AS ratings
    FROM order_ratings r, unnest(r.tags) AS tag WHERE r.store_id = ${A.id}::uuid GROUP BY tag`;
  assert.deepEqual(summarizeRatingTags(4, counted), {
    ratings: 4,
    praise: [{ code: "fast_delivery", label: "توصيل سريع", percent: 50 }],
    complaints: [{ code: "late_delivery", label: "تأخّر التوصيل", percent: 25 }],
  });
  const mine = (await shopper.request("/market/ratings?limit=1")).payload;
  assert.equal(mine.ratings.length, 1);
  assert.ok(mine.nextCursor);
  const mine2 = (
    await shopper.request(`/market/ratings?limit=1&cursor=${encodeURIComponent(mine.nextCursor)}`)
  ).payload;
  assert.deepEqual(
    [mine.ratings[0].order.id, mine2.ratings[0].order.id].sort(),
    [delivered, pickup].sort()
  );
  assert.equal(
    (await merchant.request(m(`${delivered}/market`))).payload.rating.storeStars,
    5,
    "the store sees the rating"
  );
  await prisma.storeOrder.update({
    where: { id: pickup },
    data: { statusUpdatedAt: new Date(Date.now() - 31 * 86_400_000) },
  });
  assert.equal(
    (
      await shopper.request(`/market/orders/${pickup}/rating`, {
        method: "PUT",
        body: { storeStars: 2 },
      })
    ).payload.error.code,
    "RATING_WINDOW_CLOSED"
  );
  summary.rating = true;

  // ── 7. return ────────────────────────────────────────────────────────────
  assert.equal(
    (
      await shopper.request(`/market/orders/${delivered}/return`, {
        method: "POST",
        body: { reasonCode: "other" },
      })
    ).status,
    422,
    "«سبب آخر» needs words"
  );
  const asked = await shopper.request(`/market/orders/${delivered}/return`, {
    method: "POST",
    body: { reasonCode: "damaged", details: "الزجاجة مكسورة" },
  });
  assert.equal(asked.status, 201, JSON.stringify(asked.payload));
  const state = (await view(delivered)).afterSales;
  assert.deepEqual([state.returnRequest.status, state.canReturn], ["requested", false]);
  assert.equal(state.returnRequest.kind, "refund", "ق-315: no kind asked is a refund");
  const deliveredAt = await prisma.ledgerEntry.findFirstOrThrow({
    where: { orderId: delivered, entryType: "order_completed" },
  });
  assert.equal(
    new Date(state.returnBy).valueOf(),
    deliveredAt.createdAt.valueOf() + 7 * 86_400_000,
    "ق-315: the store's window, 7 days from delivery by default"
  );
  assert.equal(
    (await shopper.request(`/market/orders/${delivered}/return`, { method: "DELETE" })).payload
      .returnRequest.status,
    "withdrawn"
  );
  assert.equal((await view(delivered)).afterSales.canReturn, true, "withdrawn: may ask again");
  const second = await shopper.request(`/market/orders/${delivered}/return`, {
    method: "POST",
    body: { reasonCode: "damaged", details: "الزجاجة مكسورة", kind: "refund" },
  });
  assert.equal(second.payload.returnRequest.kind, "refund");
  const decided = await merchant.request(
    `/merchant/stores/${A.slug}/returns/${second.payload.returnRequest.id}/decision`,
    { method: "POST", body: { approve: true, note: "سنستلمه غداً" } }
  );
  assert.equal(decided.status, 200, JSON.stringify(decided.payload));
  const done = await view(delivered);
  assert.deepEqual(
    [
      done.order.status,
      done.afterSales.returnRequest.status,
      done.afterSales.returnRequest.decisionNote,
      done.afterSales.canReturn,
    ],
    ["returned", "approved", "سنستلمه غداً", false]
  );
  summary.returns = true;

  // ── 8. ق-393: 30,000 bought in the market puts 900 on the merchant's account; in his own store, zero.
  const fromMarket = await buy([[watch.id, 1]]);
  const inStore = await merchant.request(`/merchant/stores/${A.slug}/manual-orders`, {
    method: "POST",
    body: {
      idempotencyKey: `${testId}-own-store`,
      customer: { fullName: "زبون المتجر", phone },
      address: { governorate: "بغداد", city: "الكرادة", landmark: "شارع ٦٢" },
      items: [{ variantId: (await variantOf(watch.id)).id, quantity: 1 }],
    },
  });
  assert.equal(inStore.status, 201, JSON.stringify(inStore.payload));
  const commissionOn = async (orderId) => {
    await moveTo(orderId, "processing", "preparation", "out_for_delivery", "completed");
    const entry = await prisma.ledgerEntry.findFirstOrThrow({
      where: { orderId, entryType: "order_completed" },
    });
    return [entry.subtotalIqd, entry.commissionIqd];
  };
  assert.deepEqual(await commissionOn(fromMarket), [30_000, 900]);
  assert.deepEqual(await commissionOn(inStore.payload.order.id), [30_000, 0]);
  summary.commission = true;

  console.log(JSON.stringify({ suite: "market-orders", ok: true, summary }, null, 2));
} finally {
  await prisma.store
    .updateMany({
      where: { id: { in: created.stores } },
      data: { marketStatus: "unlisted", marketStatusAt: new Date() },
    })
    .catch(() => undefined);
  server.close();
  await prisma.$disconnect();
}
