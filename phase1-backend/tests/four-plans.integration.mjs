/**
 * ق-558 — the four plans: «المجانية», «باقة 45», «باقة 85» and «المخصصة».
 *
 *   1. ONE SET OF NUMBERS: the public prices, the owner's screen and the merchant's own page give
 *      the same limits and the same open features for each plan, and a year is eight months.
 *   2. SHUT MEANS SHUT: on the free plan another font, the abandoned-cart reminder, the card, the
 *      platform's domain, bundles and roles are refused by name; the logo's colour is his. On
 *      «باقة 45» the same acts go through.
 *   3. CATEGORIES are counted: a new one, a file's and a restored one stop at the plan's number.
 *   4. NO LIMIT is no limit: «باقة 85» takes more of everything than «باقة 45» sells.
 *   5. A LOCKED FEATURE names the smallest plan on sale that opens it.
 *   6. A PLAN MADE FOR ONE MERCHANT is assigned from the owner's desk, is not among the prices and
 *      cannot be asked for by anybody else.
 *   7. NATURAL USE: past 5,000 orders in a month on a plan with no limit the owner is told, once.
 *   8. THE FREE MONTH OVER: its features stop the same day, and what he set stays.
 *
 * Run: pnpm four-plans:test
 */
import assert from "node:assert/strict";
import { noDaysLeft, planChange } from "./helpers/plan-change.js";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
process.env.CODIQ_PAYMENTS_PROVIDER = "fake";
process.env.CODIQ_PAYMENTS_WEBHOOK_SECRET = "test-only-webhook-secret-of-at-least-32-chars";
const testId = `fp${Date.now().toString(36)}`;
const { prisma, server, base, request } = await startTestApi("four-plans-test-secret-only");
const { UNLIMITED } = await import("../../shared/plans/limits.ts");
const { queueNaturalUseMails } = await import("../src/services/entitlement/natural-use.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");
const { expireLapsedTrials } = await import("../src/notifications/trial-expiry-scanner.ts");

const COUNTS = [
  "max_stores",
  "max_staff",
  "max_products",
  "max_categories",
  "max_monthly_orders",
  "max_monthly_codes",
  "max_image_storage_mb",
];
const ALL = UNLIMITED;
const NUMBERS = {
  free: [1, 1, 30, 3, 30, 10, 600],
  growth: [3, 3, 600, 30, 1600, 300, 5 * 1024],
  pro: [6, ALL, ALL, ALL, ALL, 900, 19 * 1024],
  custom: [6, ALL, ALL, ALL, ALL, 900, 19 * 1024],
};
const NAMES = { free: "المجانية", growth: "باقة 45", pro: "باقة 85", custom: "المخصصة" };
const PRICES = { free: 0, growth: 45_000, pro: 85_000, custom: 150_000 };
/** What the free plan has shut; «باقة 45» opens all of it but the last two. */
const FROM_85 = ["api_keys", "webhooks"];
const FROM_45 = [
  ...["custom_domain", "custom_roles", "bundles", "social_pixels", "integrations"],
  ...["customer_reliability", "themes", "abandoned_cart", "card_payment", "auto_whatsapp"],
  "smart_assistant",
];
const openIn = { free: [], growth: FROM_45, pro: [...FROM_45, ...FROM_85] };
openIn.custom = openIn.pro;

const digits = String(Date.now()).slice(-7);
const planCodes = [];
let people = 0;
try {
  const owner = await platformOwnerToken(request, testId);
  const merchant = async () => {
    people += 1;
    const store = await merchantWithOneStore(request, prisma, {
      ...{ testId, tag: `m${people}`, phone: `+96477${digits}${people}` },
      password: "FourPlans!2026",
    });
    const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
    const moveTo = async (planCode) => {
      const body = await planChange(prisma, merchantId, {
        ...{ planCode, paymentReceived: true, acceptLostDays: true },
      });
      const at = `/platform/merchants/${merchantId}/subscription`;
      const moved = await request(at, { method: "PUT", token: owner, body });
      assert.equal(moved.status, 200, JSON.stringify(moved.payload));
      await noDaysLeft(prisma, merchantId);
    };
    const on = (path, method = "GET", body = undefined) =>
      request(`/merchant/stores/${store.slug}${path}`, { method, token: store.token, body });
    const look = async (fields) => {
      const form = new FormData();
      for (const [name, value] of Object.entries(fields)) form.set(name, value);
      const answer = await fetch(`${base}/merchant/stores/${store.slug}/look`, {
        ...{ method: "POST", body: form },
        headers: { origin: base, authorization: `Bearer ${store.token}` },
      });
      return { status: answer.status, payload: await answer.json() };
    };
    return { ...store, merchantId, moveTo, on, look };
  };
  const refusedByPlan = (answer, name) => {
    assert.equal(answer.status, 403, `${name}: ${JSON.stringify(answer.payload)}`);
    assert.equal(answer.payload.error.code, "PLAN_FEATURE_LOCKED", name);
  };

  // ── 1. one set of numbers ──────────────────────────────────────────────────
  const prices = (await request("/public/plans")).payload.plans;
  const desk = (await request("/platform/plans", { token: owner })).payload.plans;
  const mine = await merchant();
  assert.deepEqual(
    prices.map((plan) => plan.code),
    ["free", "growth", "pro", "custom"],
    "the prices, in their order"
  );
  assert.deepEqual(
    prices.map((plan) => plan.byAgreement),
    [false, false, false, true]
  );
  for (const [code, numbers] of Object.entries(NUMBERS)) {
    const wanted = Object.fromEntries(COUNTS.map((name, at) => [name, numbers[at]]));
    const counts = (limits) => Object.fromEntries(COUNTS.map((name) => [name, limits[name]]));
    const open = (switches) =>
      Object.keys(switches)
        .filter((name) => switches[name])
        .sort();
    const shown = prices.find((plan) => plan.code === code);
    const held = desk.find((plan) => plan.code === code);
    await mine.moveTo(code);
    const page = await request("/merchant/subscription", { token: mine.token });
    const { plan: his, entitlements } = page.payload;
    his.limits = Object.fromEntries(entitlements.map((one) => [one.feature, one.limit]));
    held.limits.max_monthly_codes = held.monthlyCodes; // its own field on the owner's screen
    const { allowance } = (await request("/merchant/message-credit", { token: mine.token }))
      .payload;
    his.limits.max_monthly_codes = allowance;
    for (const [where, plan] of Object.entries({ shown, held, his })) {
      assert.equal(plan.name, NAMES[code], `${code}, ${where}`);
      assert.equal(plan.monthlyPriceIqd, PRICES[code], `${code}, ${where}`);
      assert.deepEqual(counts(plan.limits), wanted, `${code}, ${where}`);
    }
    assert.equal(shown.annualPriceIqd, PRICES[code] * 8, `${code}: a year is eight months`);
    assert.equal(held.annualMonthsFree, 4);
    assert.deepEqual(open(shown.switches), [...openIn[code]].sort(), `${code}: what it opens`);
    const switches = (await mine.on("/plan-switches")).payload;
    assert.deepEqual(open(switches.switches), [...openIn[code]].sort(), `${code}: open to him`);
  }

  // ── 2. shut means shut ─────────────────────────────────────────────────────
  const rule = await request("/platform/feature-flags/store_card_payments/rules", {
    ...{ method: "POST", token: owner },
    body: { scope: "store", enabled: true, storeSlug: mine.slug },
  });
  assert.equal(rule.status, 201, JSON.stringify(rule.payload));
  const acts = {
    themes: () => mine.look({ font: "cairo" }),
    abandoned_cart: () =>
      mine.on("/marketing/abandoned-carts/settings", "PUT", { enabled: true, windowHours: 24 }),
    bundles: () => mine.on("/bundles", "POST", {}),
    custom_roles: () =>
      mine.on("/staff-roles", "POST", { name: "الكاشير", permissions: ["orders.view"] }),
    custom_domain: () => mine.on("/domain", "POST", { hostname: `shop.${testId}.example` }),
    social_pixels: () =>
      mine.on("/marketing/integrations", "PUT", { metaPixelId: "1234567890123" }),
  };
  await mine.moveTo("free");
  for (const [name, act] of Object.entries(acts)) refusedByPlan(await act(), name);
  const colour = await mine.look({ accent: "#0a7a5c", font: "rubik" });
  assert.equal(colour.status, 200, "his colour, and the font every store starts with");
  const off = await mine.on("/marketing/abandoned-carts/settings", "PUT", { enabled: false });
  assert.equal(off.status, 200, "turning it off is his at any time");
  const card = () => mine.on("/payment-methods/card", "PUT", { isEnabled: true });
  const method = async () =>
    (await mine.on("/payment-methods")).payload.methods.find((one) => one.code === "card");
  assert.notEqual((await card()).status, 200, "the card is a paid plan's");
  assert.match((await method()).unavailableReason, /ليس في باقتك/);

  await mine.moveTo("growth");
  for (const [name, act] of Object.entries(acts)) {
    const answer = await act();
    assert.notEqual(answer.payload.error?.code, "PLAN_FEATURE_LOCKED", name);
  }
  assert.equal((await card()).status, 200, "«باقة 45» takes the card");
  assert.equal((await method()).enabled, true);

  // ── 3. categories are counted ──────────────────────────────────────────────
  const shop = await merchant();
  await shop.moveTo("free");
  const category = (name) => shop.on("/catalog/categories", "POST", { name });
  const [first] = [await category("قمصان"), await category("أحذية"), await category("حقائب")];
  assert.equal(first.status, 201, JSON.stringify(first.payload));
  const fourth = await category("ساعات");
  assert.equal(fourth.status, 403, JSON.stringify(fourth.payload));
  assert.equal(fourth.payload.error.code, "PLAN_LIMIT_EXCEEDED");
  assert.match(fourth.payload.error.message, /3/);
  const file = new FormData();
  const row =
    "product_sku,product_name,category_path,variant_sku,price_iqd\nW1,ساعة,ساعات,W1-1,25000\n";
  file.set("file", new Blob([row], { type: "text/csv" }), "products.csv");
  const imported = await fetch(`${base}/merchant/stores/${shop.slug}/catalog/import/products`, {
    ...{ method: "POST", body: file },
    headers: { origin: base, authorization: `Bearer ${shop.token}` },
  });
  const said = await imported.json();
  assert.equal(said.error?.code, "PLAN_LIMIT_EXCEEDED", JSON.stringify(said));
  assert.equal(await prisma.product.count({ where: { storeId: shop.id } }), 0, "and nothing of it");
  const { id } = first.payload.category;
  assert.equal((await shop.on(`/catalog/categories/${id}`, "DELETE")).status, 200);
  assert.equal((await category("ساعات")).status, 201, "one gone, one more");
  const back = await shop.on(`/trash/product_category/${id}/restore`, "POST", {});
  assert.equal(back.payload.error?.code, "PLAN_LIMIT_EXCEEDED", JSON.stringify(back.payload));

  // ── 4. no limit is no limit ────────────────────────────────────────────────
  await shop.moveTo("pro");
  await prisma.productCategory.createMany({
    data: Array.from({ length: 40 }, (_, at) => ({
      ...{ storeId: shop.id, name: `قسم ${at}`, normalizedName: `قسم ${at}`, position: at + 10 },
    })),
  });
  assert.equal((await category("ما بعد الثلاثين")).status, 201);

  // ── 5. what opens a locked feature ─────────────────────────────────────────
  await shop.moveTo("free");
  const { openedBy } = (await shop.on("/plan-switches")).payload;
  assert.equal(openedBy.themes, "باقة 45");
  assert.equal(openedBy.api_keys, "باقة 85");

  // ── 6. a plan made for one merchant ────────────────────────────────────────
  const code = `${testId}-one`;
  const limits = Object.fromEntries(COUNTS.map((name, at) => [name, NUMBERS.pro[at]]));
  const made = await request("/platform/plans", {
    ...{ method: "POST", token: owner },
    body: { code, name: "سلسلة متاجر", monthlyPriceIqd: 200_000, isListed: false, limits },
  });
  assert.equal(made.status, 201, JSON.stringify(made.payload));
  planCodes.push(code);
  const after = (await request("/public/plans")).payload.plans.map((plan) => plan.code);
  assert.ok(!after.includes(code), "not among the prices");
  const ask = (planCode) =>
    request("/merchant/subscription/upgrade-request", {
      ...{ method: "POST", token: shop.token, body: { planCode } },
    });
  assert.equal((await ask(code)).status, 404, "nor to be asked for");
  await shop.moveTo(code);
  const own = (await request("/merchant/subscription", { token: shop.token })).payload.plan;
  assert.deepEqual([own.name, own.monthlyPriceIqd], ["سلسلة متاجر", 200_000]);

  // ── 7. natural use ─────────────────────────────────────────────────────────
  await mine.moveTo("pro");
  const orders = (store, count, prefix) =>
    prisma.storeOrder.createMany({
      data: Array.from({ length: count }, (_, at) => ({
        ...{ storeId: store.id, orderNumber: `${prefix}-${at}`, customerName: "زبون" },
        ...{ subtotalIqd: 5000, totalIqd: 5000, source: "storefront", status: "new" },
      })),
    });
  const told = () =>
    prisma.notificationOutbox.findMany({
      where: {
        eventType: "platform.natural_use_passed",
        dedupeKey: { startsWith: `natural_use:${mine.merchantId}:` },
      },
    });
  await orders(mine, 4999, "N");
  await orders(shop, 5000, "S");
  await queueNaturalUseMails();
  assert.equal((await told()).length, 0, "4,999 is a store's month");
  await orders(mine, 1, "M");
  await Promise.all([queueNaturalUseMails(), queueNaturalUseMails()]);
  await queueNaturalUseMails();
  const owners = await prisma.platformOwner.count({ where: { isActive: true } });
  const letters = await told();
  assert.equal(letters.length, owners, "each owner once in the month");
  const letter = renderMessage(letters[0]);
  assert.match(letter.body, /٥٬٠٠٠/);
  assert.match(letter.body, /باقة 85/);
  const agreed = { startsWith: `natural_use:${shop.merchantId}:` };
  const none = await prisma.notificationOutbox.count({ where: { dedupeKey: agreed } });
  assert.equal(none, 0, "a plan agreed with him brings none");

  // ── 8. the free month over ─────────────────────────────────────────────────
  const trying = await merchant();
  const fontOf = async (store) =>
    (await request(`/store/${store.slug}/public-config`)).payload.theme?.font;
  assert.equal((await trying.look({ font: "tajawal" })).status, 200, "«باقة 45», free for a month");
  assert.equal(await fontOf(trying), "tajawal");
  await prisma.merchantSubscription.updateMany({
    where: { merchantId: trying.merchantId, status: "active" },
    data: {
      startedAt: new Date(Date.now() - 37 * 86_400_000 - 60_000),
      endsAt: new Date(Date.now() - 60_000),
    },
  });
  assert.equal(await fontOf(trying), undefined, "stopped before any sweep");
  await expireLapsedTrials();
  assert.equal(await fontOf(trying), undefined);
  refusedByPlan(await trying.look({ font: "cairo" }), "themes");
  const { themeFont } = await prisma.store.findUniqueOrThrow({ where: { id: trying.id } });
  assert.equal(themeFont, "tajawal", "what he set is kept");
  await trying.moveTo("growth");
  assert.equal(await fontOf(trying), "tajawal", "and comes back with it");

  // ── 9. the free plan's ten codes ───────────────────────────────────────────
  await trying.moveTo("free");
  const credit = await request("/merchant/message-credit", { token: trying.token });
  assert.equal(credit.status, 200, JSON.stringify(credit.payload));
  const { allowance, left, low } = credit.payload;
  assert.deepEqual([allowance, left, low], [10, 10, false], "no «قاربت على النهاية» on day one");

  console.log(JSON.stringify({ suite: "four-plans", status: "passed" }));
} finally {
  const whose = { plan: { code: { in: planCodes } } };
  await prisma.merchantSubscription.deleteMany({ where: whose }).catch(() => {});
  await prisma.plan.deleteMany({ where: { code: { in: planCodes } } }).catch(() => {});
  server.close();
  await prisma.$disconnect();
}
