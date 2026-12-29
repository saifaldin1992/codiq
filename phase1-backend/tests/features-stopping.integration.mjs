/**
 * ق-511 (ق-437) — a merchant moved to a smaller plan.
 *
 *   1. NOTICE: what the new plan does not open keeps working for seven days; one mail and one line
 *      over his dashboard name it, with its day;
 *   2. THE WEEK: he may still write, and what he set up still runs — his domain, his team's role,
 *      his bundle, his pixels, his key and his webhook;
 *   3. THE DAY PASSES: each stops where it is used, and nothing he set up is deleted. A role that
 *      stopped never opens more to its holder than it did;
 *   4. A SECOND smaller plan does not start the seven days again;
 *   5. THE PLAN COMES BACK: everything works as it was, with nothing to set up again;
 *   6. a plan that opens the same features stops nothing and mails nothing.
 *
 * Run: pnpm features-stopping:test
 */
import assert from "node:assert/strict";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { hireOrderStaff } from "./helpers/order-staff.mjs";
import { planChange } from "./helpers/plan-change.ts";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
process.env.CODIQ_PUBLIC_BASE_URL = "https://codiq.example";
const testId = `fs${Date.now().toString(36)}`;
const DAY = 86_400_000;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "features-stopping-test-secret-only-not-for-production"
);
const { enqueueWebhookEvent } = await import("../src/modules/store-webhooks/dispatch.ts");
const { storeForHost, forgetAddress } = await import("../src/services/store-host.service.ts");
const { merchantsOpening } = await import("../src/services/entitlement/switches.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");

/** Each feature, by the name he is told it with. */
const NAMED = [
  ["custom_domain", "دومين خاصّ"],
  ["custom_roles", "أدوار مخصّصة للفريق"],
  ["bundles", "الحزم"],
  ["social_pixels", "بكسل ميتا وتيك توك"],
  ["integrations", "بكسل سناب وكوكل"],
  ["api_keys", "مفاتيح الربط"],
  ["webhooks", "روابط الإشعار"],
  ["themes", "خط المتجر"],
  ["abandoned_cart", "تذكير السلة المتروكة"],
];
const NAMES = NAMED.map(([, name]) => name);
/** Not open to any merchant yet: they stop with the others, and nobody is written to of them. */
const UNTOLD = ["customer_reliability", "card_payment", "auto_whatsapp", "smart_assistant"];
const FEATURES = [...NAMED.map(([code]) => code), ...UNTOLD];
const all = (value) => Object.fromEntries(FEATURES.map((code) => [code, value]));
const planCodes = [];

try {
  // ── the plans, the merchant and what he set up ─────────────────────────────
  const owner = await platformOwnerToken(request, testId);
  const makePlan = async (suffix, switches) => {
    const code = `${testId}-${suffix}`;
    const limits = { max_stores: 5, max_products: 100, max_staff: 10, max_monthly_orders: 100 };
    const made = await request("/platform/plans", {
      method: "POST",
      token: owner,
      body: { code, name: `باقة ${suffix}`, limits: { ...limits, ...switches } },
    });
    assert.equal(made.status, 201, JSON.stringify(made.payload));
    planCodes.push(code);
    return code;
  };
  const large = await makePlan("large", all(1));
  const twin = await makePlan("twin", all(1));
  const small = await makePlan("small", all(0));
  const smaller = await makePlan("smaller", all(0));

  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96479${String(Date.now()).slice(-8)}`,
    password: "FeaturesStop!2026",
  });
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  const moveTo = async (planCode) => {
    const moved = await request(`/platform/merchants/${merchantId}/subscription`, {
      method: "PUT",
      token: owner,
      body: await planChange(prisma, merchantId, { planCode, paymentReceived: true }),
    });
    assert.equal(moved.status, 200, JSON.stringify(moved.payload));
  };
  const at = (path) => `/merchant/stores/${store.slug}${path}`;
  const his = async (path, method = "GET", body = undefined) => {
    const answer = await request(at(path), { method, token: store.token, body });
    assert.ok(answer.status < 300, `${method} ${path}: ${JSON.stringify(answer.payload)}`);
    return answer.payload;
  };
  await moveTo(large);

  const variantOf = async (sku, priceIqd) => {
    const product = await prisma.product.create({
      data: { storeId: store.id, sku: `${testId}-${sku}`, name: sku, priceIqd, stockQuantity: 20 },
    });
    return prisma.productVariant.findFirstOrThrow({ where: { productId: product.id } });
  };
  const [perfume, soap] = [await variantOf("P", 10_000), await variantOf("S", 5_000)];
  const bundleBody = {
    name: "عطر وصابون",
    priceIqd: 12_000,
    items: [
      { variantId: perfume.id, quantity: 1 },
      { variantId: soap.id, quantity: 1 },
    ],
  };
  const { bundle } = await his("/bundles", "POST", bundleBody);
  const shopper = cookieBrowser(base);
  for (const { productId, id } of [perfume, soap]) {
    const added = await shopper.request(`/store/${store.slug}/cart/items`, {
      method: "POST",
      body: { productId, variantId: id, quantity: 1 },
    });
    assert.ok(added.status < 300, JSON.stringify(added.payload));
  }
  await his("/marketing/integrations", "PUT", {
    metaPixelId: "123456789",
    ga4MeasurementId: "G-ABC123XYZ",
    isEnabled: true,
  });
  const { key, secret } = await his("/api-keys", "POST", { name: "المخزن" });
  const apiKey = secret ?? key.secret;
  await his("/webhooks", "POST", {
    url: "https://hooks.example.com/codiq",
    events: ["order.created"],
  });
  // A role that sees customers and not stock: not a part of «موظف متجر», nor the whole of it.
  const { role } = await his("/staff-roles", "POST", {
    name: "خدمة العملاء",
    permissions: ["orders.view", "customers.view"],
  });
  await hireOrderStaff(request, base, { ...store, testId });
  const membership = await prisma.storeStaffMembership.findFirstOrThrow({
    where: { storeId: store.id },
  });
  await his(`/team/${membership.id}/custom-role`, "PUT", { roleId: role.id });
  // The new role ended the session he had; the sign-in page asks him for it again.
  const signedIn = await request(`/auth/staff/stores/${store.slug}/login`, {
    method: "POST",
    body: { email: `${testId}.staff@codiq.test`, password: `${testId}-staff-temp-pass` },
  });
  const employee = signedIn.payload.accessToken;
  assert.ok(employee, JSON.stringify(signedIn.payload));
  const host = `shop.${testId}.example`;
  await prisma.storeDomain.create({
    data: {
      storeId: store.id,
      hostname: host,
      token: "codiq-verify=test",
      status: "active",
      createdBy: merchantId,
      activatedAt: new Date(),
      lastCheckedAt: new Date(),
    },
  });
  await prisma.store.update({ where: { id: store.id }, data: { customDomain: host } });

  await prisma.store.update({ where: { id: store.id }, data: { themeFont: "cairo" } });

  /** What works now, each asked where it is used. */
  const working = async () => {
    forgetAddress(host);
    const config = await request(`/store/${store.slug}/public-config`);
    const cart = await shopper.request(`/store/${store.slug}/cart/bundles`);
    const page = await request(`/store/${store.slug}/bundles/${bundle.id}`);
    assert.equal(page.status === 200, cart.payload.totalIqd > 0, "its page and its saving agree");
    const byKey = await request(at("/products"), { token: apiKey });
    const sent = await enqueueWebhookEvent(store.id, "order.created", { orderId: "x" });
    const asEmployee = (path) => request(at(path), { token: employee });
    const [customers, stock] = [await asEmployee("/customers"), await asEmployee("/products")];
    assert.equal(stock.status, 403, "his role never showed him the catalogue");
    assert.equal((await asEmployee("/orders")).status, 200, "orders are in both roles");
    return {
      custom_domain: await storeForHost(host).then(
        (found) => found.slug === store.slug,
        () => false
      ),
      custom_roles: customers.status === 200,
      bundles: cart.payload.totalIqd === 3_000,
      social_pixels: Boolean(config.payload.pixels?.metaPixelId),
      integrations: Boolean(config.payload.pixels?.ga4MeasurementId),
      api_keys: byKey.status === 200,
      webhooks: sent.length === 1,
      themes: config.payload.theme?.font === "cairo",
      abandoned_cart: (await merchantsOpening([merchantId], "abandoned_cart")).has(merchantId),
    };
  };
  const everything = Object.fromEntries(NAMED.map(([code]) => [code, true]));
  const nothing = Object.fromEntries(Object.keys(everything).map((code) => [code, false]));
  const notice = async () => (await his("/availability/notices")).featuresStopping;
  const mails = () =>
    prisma.notificationOutbox.findMany({
      where: {
        eventType: "subscription.features_stopping",
        payload: { path: ["merchantId"], equals: merchantId },
      },
      orderBy: { createdAt: "asc" },
    });
  const switches = async () => (await his("/plan-switches")).switches;
  assert.deepEqual(await working(), everything);

  // ── 6. a plan that opens the same ──────────────────────────────────────────
  await moveTo(twin);
  assert.equal(await notice(), null);
  assert.equal((await mails()).length, 0);

  // ── 1, 2. the smaller plan, and the week ───────────────────────────────────
  await moveTo(small);
  assert.deepEqual(await switches(), all(true), "he may use it for seven days yet");
  assert.deepEqual(await working(), everything);
  await his(`/bundles/${bundle.id}`, "PUT", bundleBody);
  const [told, ...rest] = await notice();
  assert.equal(rest.length, 0, "one day for all of it");
  assert.deepEqual(told.features, NAMES);
  const days = (new Date(told.stopsAt).valueOf() - Date.now()) / DAY;
  assert.ok(days > 6.99 && days <= 7, `${days} days`);
  const [mail, ...more] = await mails();
  assert.equal(more.length, 0);
  assert.equal(mail.recipient, store.email ?? mail.recipient);
  const { subject, body, html } = renderMessage(mail, "كودك");
  for (const name of NAMES) assert.ok(body.includes(name) && html.includes(name), name);
  assert.match(subject, /تتوقف|يتوقف/);
  assert.match(body, /باقة small/);
  const said = new Intl.DateTimeFormat("ar-IQ-u-nu-latn", {
    dateStyle: "long",
    timeZone: "Asia/Baghdad",
  });
  assert.ok(body.includes(said.format(new Date(told.stopsAt))), "the day itself");
  assert.match(body, /محفوظ/, "what he set up is kept");

  // ── 4. a second smaller plan keeps the first day ───────────────────────────
  await moveTo(smaller);
  assert.equal((await notice())[0].stopsAt, told.stopsAt);
  assert.equal((await mails()).length, 1, "he was told already");

  // ── 3. the day passes ──────────────────────────────────────────────────────
  const { settleStoreDomains } = await import("../src/services/store-domain-pause.ts");
  const dayPasses = async () => {
    const { count } = await prisma.merchantSubscription.updateMany({
      where: { merchantId, status: "active" },
      data: {
        featuresStopping: Object.fromEntries(
          FEATURES.map((code) => [code, new Date(Date.now() - 1000).toISOString()])
        ),
      },
    });
    assert.equal(count, 1);
    await settleStoreDomains();
  };
  await dayPasses();
  assert.deepEqual(await working(), nothing);
  assert.deepEqual(await switches(), all(false));
  assert.equal(await notice(), null);
  const refusedKey = await request(at("/products"), { token: apiKey });
  assert.equal(refusedKey.payload.error.code, "PLAN_FEATURE_LOCKED");
  assert.equal((await his("/bundles")).bundles.length, 1, "kept");
  assert.equal((await his("/marketing/integrations")).settings.metaPixelId, "123456789");
  assert.equal((await his("/staff-roles")).roles.length, 1);
  assert.equal((await his("/domain")).domain.status, "active");
  // Moved between two plans that both lack it, it stays stopped.
  await moveTo(small);
  assert.deepEqual(await working(), nothing);
  assert.equal((await mails()).length, 1);

  // ── 5. the plan comes back ─────────────────────────────────────────────────
  await moveTo(large);
  assert.deepEqual(await working(), everything, "as it was, at once");
  assert.deepEqual(await switches(), all(true));

  console.log(JSON.stringify({ suite: "features-stopping", status: "passed" }));
} finally {
  await prisma.merchantSubscription
    .deleteMany({ where: { plan: { code: { in: planCodes } } } })
    .catch(() => {});
  await prisma.plan.deleteMany({ where: { code: { in: planCodes } } }).catch(() => {});
  server.close();
  await prisma.$disconnect();
}
