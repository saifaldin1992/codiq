/**
 * Ideas study ل-13 — the features a plan opens.
 *
 *   1. The owner's plan carries its switches beside its limits (custom domain, custom roles,
 *      bundles, the ad pixels, and — ق-342 — API keys and webhooks), each 1 or 0.
 *   2. On a plan that locks them, the store's screens read what the plan opens, and every write
 *      into a locked feature is refused by name (PLAN_FEATURE_LOCKED); reading stays open.
 *   3. On a plan that opens them, the same writes go through.
 *   4. Terms that do not mention the switches — a version published before they existed —
 *      leave every feature open: a merchant keeps what he subscribed with until he renews. The
 *      one exception is opt-in (ق-365, «موثوقيّة الزبون»): only terms that say 1 open it.
 *
 *   5. ق-539: «بكسل ميتا وتيك توك» is a switch of its own. A plan may sell it and not Snap and
 *      Google; an id is refused by name where its half is shut; and terms published before
 *      it say of it what they said of the pixels as one.
 *
 * Run: pnpm plan-switches:test
 */
import { noDaysLeft, planChange } from "./helpers/plan-change.js";
import assert from "node:assert/strict";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `ps${Date.now().toString(36)}`;
const { merchantWithOneStore } = await import("./helpers/merchant-sign-in.mjs");
const { startTestApi } = await import("./helpers/json-app.mjs");
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "plan-switches-test-secret-only-not-for-production"
);

const LIMITS = {
  max_stores: 5,
  max_products: 100,
  max_staff: 10,
  max_monthly_orders: 100,
  max_image_storage_mb: 100,
};
const SWITCHES = [
  "custom_domain",
  "custom_roles",
  "bundles",
  "social_pixels",
  "integrations",
  "api_keys",
  "webhooks",
  "customer_reliability", // ق-365: opt-in
  "themes", // ق-558
  "abandoned_cart",
  "card_payment",
  "auto_whatsapp",
  "smart_assistant",
];
const planCodes = [];

try {
  const owner = await platformOwnerToken(request, testId);
  const makePlan = async (suffix, limits) => {
    const code = `${testId}-${suffix}`;
    const made = await request("/platform/plans", {
      method: "POST",
      token: owner,
      body: { code, name: `خطة ${suffix}`, limits },
    });
    assert.equal(made.status, 201, JSON.stringify(made.payload));
    planCodes.push(code);
    return code;
  };
  const closed = await makePlan(
    "closed",
    Object.assign({ ...LIMITS }, ...SWITCHES.map((code) => ({ [code]: 0 })))
  );
  const open = await makePlan(
    "open",
    Object.assign({ ...LIMITS }, ...SWITCHES.map((code) => ({ [code]: 1 })))
  );
  const silent = await makePlan("silent", LIMITS);

  // ---------- 1. a switch is 1 or 0 ----------
  const two = await request("/platform/plans", {
    method: "POST",
    token: owner,
    body: { code: `${testId}-bad`, name: "خطة سيّئة", limits: { bundles: 2 } },
  });
  assert.equal(two.status, 422, JSON.stringify(two.payload));

  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96479${String(Date.now()).slice(-8)}`,
    password: "PlanSwitches!2026",
  });
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  const assign = async (planCode) => {
    const moved = await request(`/platform/merchants/${merchantId}/subscription`, {
      method: "PUT",
      token: owner,
      body: await planChange(prisma, merchantId, {
        ...{ planCode, paymentReceived: true, acceptLostDays: true },
      }),
    });
    assert.equal(moved.status, 200, JSON.stringify(moved.payload));
  };
  const at = (path) => `/merchant/stores/${store.slug}${path}`;
  const writes = () =>
    Promise.all([
      request(at("/bundles"), { method: "POST", token: store.token, body: {} }),
      request(at("/staff-roles"), {
        method: "POST",
        token: store.token,
        body: { name: "خدمة العملاء", permissions: ["orders.view"] },
      }),
      request(at("/marketing/integrations"), {
        method: "PUT",
        token: store.token,
        body: { isEnabled: false },
      }),
      // ق-334: «نطاق خاصّ» — with domains unconfigured an open plan answers 503, not 403.
      request(at("/domain"), {
        method: "POST",
        token: store.token,
        body: { hostname: `shop.${testId}.example` },
      }),
      // ق-342: making a key or a webhook needs a plan that opens it.
      request(at("/api-keys"), { method: "POST", token: store.token, body: { name: "المخزن" } }),
      request(at("/webhooks"), {
        method: "POST",
        token: store.token,
        body: { url: "https://hooks.example.com/codiq", events: ["order.created"] },
      }),
    ]);
  const switchesNow = async () => {
    const read = await request(at("/plan-switches"), { token: store.token });
    assert.equal(read.status, 200, JSON.stringify(read.payload));
    assert.equal(read.payload.storeSlug, store.slug);
    return read.payload.switches;
  };

  // ---------- 2. a plan that locks them ----------
  await assign(closed);
  await noDaysLeft(prisma, merchantId);
  assert.deepEqual(await switchesNow(), Object.fromEntries(SWITCHES.map((code) => [code, false])));
  for (const answer of await writes()) {
    assert.equal(answer.status, 403, JSON.stringify(answer.payload));
    assert.equal(answer.payload.error.code, "PLAN_FEATURE_LOCKED");
  }
  const reading = await request(at("/bundles"), { token: store.token });
  assert.equal(reading.status, 200, "reading a locked feature stays open");

  // ---------- 3. a plan that opens them ----------
  await assign(open);
  assert.ok(Object.values(await switchesNow()).every(Boolean));
  for (const answer of await writes())
    assert.notEqual(answer.status, 403, JSON.stringify(answer.payload));

  // ---------- 4. terms silent about the switches leave them open ----------
  await assign(silent);
  await noDaysLeft(prisma, merchantId);
  //    — except an opt-in switch (ق-365), which only a «1» opens: it shows other stores' outcomes.
  const silentView = await switchesNow();
  assert.deepEqual(
    Object.entries(silentView).filter(([, isOpen]) => !isOpen),
    [["customer_reliability", false]],
    "silent terms lock only the opt-in switch"
  );

  // ---------- 5. Meta and TikTok apart from Snap and Google (ق-539) ----------
  const pixels = (body) =>
    request(at("/marketing/integrations"), { method: "PUT", token: store.token, body });
  const shownPixels = async () =>
    (await request(`/store/${store.slug}/public-config`)).payload.pixels ?? {};
  const meta = { metaPixelId: "1234567890123", tiktokPixelId: "ABC123DEF456G" };
  const snap = { snapPixelId: "5a1b2c3d-1e2f-4a5b-8c6d-7e8f9a0b1c2d" };
  const sells = async (code) => {
    const plan = await prisma.plan.findUniqueOrThrow({
      where: { code },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    });
    const { social_pixels: social, integrations } = plan.versions[0].limits;
    return [social, integrations];
  };
  assert.deepEqual(await sells("free"), [0, 0]);
  assert.deepEqual(await sells("growth"), [1, 1]);
  assert.deepEqual(await sells("pro"), [1, 1]);

  const half = await makePlan("half", { ...LIMITS, social_pixels: 1, integrations: 0 });
  await assign(half);
  await noDaysLeft(prisma, merchantId);
  const onHalf = await switchesNow();
  assert.deepEqual([onHalf.social_pixels, onHalf.integrations], [true, false]);
  const turnedOn = await pixels({ ...meta, isEnabled: true });
  assert.equal(turnedOn.status, 200, JSON.stringify(turnedOn.payload));
  assert.deepEqual(await shownPixels(), meta);
  const snapRefused = await pixels(snap);
  assert.equal(snapRefused.status, 403, JSON.stringify(snapRefused.payload));
  assert.equal(snapRefused.payload.error.code, "PLAN_FEATURE_LOCKED");
  assert.match(snapRefused.payload.error.message, /بكسل سناب وكوكل/);
  assert.deepEqual(await shownPixels(), meta, "and nothing of it was kept");

  // Terms from before the split say «integrations» alone: shut stays shut, open stays open.
  const before = await makePlan("before", { ...LIMITS, integrations: 0 });
  await assign(before);
  await noDaysLeft(prisma, merchantId);
  const old = await switchesNow();
  assert.deepEqual([old.social_pixels, old.integrations], [false, false]);
  assert.equal((await pixels(meta)).payload.error.code, "PLAN_FEATURE_LOCKED");
  const beforeOpen = await makePlan("before-open", { ...LIMITS, integrations: 1 });
  await assign(beforeOpen);
  assert.equal((await switchesNow()).social_pixels, true);

  // A plan that keeps one half stops the other half alone, on its day (ق-511).
  assert.equal((await pixels({ ...meta, ...snap })).status, 200);
  await assign(half);
  assert.deepEqual(await shownPixels(), { ...meta, ...snap }, "seven days yet");
  await prisma.merchantSubscription.updateMany({
    where: { merchantId, status: "active" },
    data: { featuresStopping: { integrations: new Date(Date.now() - 1000).toISOString() } },
  });
  assert.deepEqual(await shownPixels(), meta, "Snap stopped, Meta and TikTok go on");

  console.log(JSON.stringify({ suite: "plan-switches", status: "passed" }));
} finally {
  await prisma.merchantSubscription
    .deleteMany({ where: { plan: { code: { in: planCodes } } } })
    .catch(() => {});
  await prisma.plan.deleteMany({ where: { code: { in: planCodes } } }).catch(() => {});
  server.close();
  await prisma.$disconnect();
}
