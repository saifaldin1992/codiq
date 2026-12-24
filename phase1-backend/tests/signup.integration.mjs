/**
 * ق-501 — signing up, on the server:
 *
 *   1. An approved merchant is let straight in: the answer sets his session and names his
 *      dashboard; the session's token is not in the answer itself. The store's name stands for a
 *      business name he was not asked for.
 *   2. The three questions are answered from inside, for his own store alone; an answer outside
 *      its list is refused and changes nothing.
 *   3. A link is free or taken before he sends the form, and a taken one comes with a free one
 *      like it.
 *   4. One who waits for the owner's decision gets no session.
 *   5. The published plans name the plan of the free month.
 *
 * Run: pnpm signup:test
 */
import assert from "node:assert/strict";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `sg${Date.now().toString(36)}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "signup-test-secret-only-not-for-production"
);
let people = 0;
const form = (tag, extra = {}) => ({
  storeName: `متجر ${tag}`,
  storeSlug: `${testId}-${tag}`,
  ownerName: "صاحب المتجر",
  phone: `077${++people}${String(Date.now()).slice(-7)}`,
  email: `${testId}.${tag}@codiq.test`,
  password: "SignupPass!2026Strong",
  ...extra,
});
/** As a browser does it: the answer's own cookie is what signs him in. */
async function signUp(body) {
  const response = await fetch(`${base}/public/merchants/register`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify(body),
  });
  const cookies = response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]);
  return { status: response.status, payload: await response.json(), cookie: cookies.join("; ") };
}
const setMode = (token, mode) =>
  request("/platform/settings/registration", { method: "PUT", token, body: { mode } });
const answer = async (cookie, tag, body) => {
  const response = await fetch(`${base}/merchant/stores/${testId}-${tag}/signup-answers`, {
    method: "PUT",
    headers: { "content-type": "application/json", origin: base, cookie },
    body: JSON.stringify(body),
  });
  return response.status;
};

const owner = await platformOwnerToken(request, testId);
try {
  assert.equal((await setMode(owner, "auto")).status, 200);

  // ── 1. straight in ───────────────────────────────────────────────────────
  const made = await signUp(form("one"));
  assert.equal(made.status, 201, JSON.stringify(made.payload));
  assert.equal(made.payload.approvalStatus, "approved");
  assert.equal(made.payload.redirectTo, `/merchant/stores/${testId}-one/dashboard`);
  assert.ok(made.cookie, "the answer signs him in");
  const token = made.cookie.split("=").slice(1).join("=");
  assert.ok(!JSON.stringify(made.payload).includes(token), "and does not say its token");
  const inside = await fetch(`${base}/merchant/session`, { headers: { cookie: made.cookie } });
  assert.equal(inside.status, 200, "he is inside");
  const merchant = await prisma.merchant.findUniqueOrThrow({
    where: { email: `${testId}.one@codiq.test` },
  });
  assert.equal(merchant.businessName, "متجر one", "the store's name stands for the business");

  // ── 2. the three questions ───────────────────────────────────────────────
  const answers = {
    businessType: "عطور",
    salesChannels: ["instagram", "instagram", "whatsapp"],
    monthlyOrders: "1-50",
  };
  const kept = () =>
    prisma.store.findUniqueOrThrow({
      where: { slug: `${testId}-one` },
      select: {
        businessType: true,
        merchant: { select: { signupChannels: true, signupMonthlyOrders: true } },
      },
    });
  const nothing = {
    businessType: null,
    merchant: { signupChannels: [], signupMonthlyOrders: null },
  };
  assert.equal(await answer(made.cookie, "one", { ...answers, monthlyOrders: "many" }), 422);
  assert.deepEqual(await kept(), nothing, "an answer outside its list changes nothing");
  const other = await signUp(form("other"));
  assert.ok([403, 404].includes(await answer(other.cookie, "one", answers)), "his store alone");
  assert.equal(await answer("", "one", answers), 401);
  assert.deepEqual(await kept(), nothing);
  assert.equal(await answer(made.cookie, "one", answers), 200);
  assert.deepEqual(await kept(), {
    businessType: "عطور",
    merchant: { signupChannels: ["instagram", "whatsapp"], signupMonthlyOrders: "1-50" },
  });

  // ── 3. a link, before the form is sent ───────────────────────────────────
  const link = (slug) => request(`/public/store-links/${encodeURIComponent(slug)}`);
  assert.deepEqual((await link(`${testId}-new`)).payload, {
    slug: `${testId}-new`,
    available: true,
    suggestion: null,
  });
  const taken = (await link(`${testId}-one`)).payload;
  assert.equal(taken.available, false);
  assert.equal(taken.suggestion, `${testId}-one-shop`);
  assert.equal((await link(taken.suggestion)).payload.available, true);
  const reserved = (await link("codiq")).payload;
  assert.equal(reserved.available, false, "a name the platform keeps is not free");
  assert.equal((await link("متجر")).status, 422);

  // ── 4. waiting for a decision ────────────────────────────────────────────
  assert.equal((await setMode(owner, "manual")).status, 200);
  const waiting = await signUp(form("waits"));
  assert.equal(waiting.status, 201, JSON.stringify(waiting.payload));
  assert.equal(waiting.payload.approvalStatus, "pending");
  assert.equal(waiting.cookie, "", "no session before the decision");
  assert.equal(waiting.payload.redirectTo, undefined);

  // ── 5. the free month, by its plan's name ────────────────────────────────
  const { plans, trial } = (await request("/public/plans")).payload;
  const started = await prisma.merchantSubscription.findFirstOrThrow({
    where: { merchantId: merchant.id },
    select: { endsAt: true, plan: { select: { code: true } } },
  });
  assert.ok(started.endsAt > new Date(), "a free month, not a paid one");
  assert.equal(trial.planCode, started.plan.code, "the plan he is really started on");
  assert.equal(trial.planName, plans.find((plan) => plan.code === trial.planCode).name);

  console.log("ق-501 signing up: all checks passed");
} finally {
  await setMode(owner, "auto");
  server.close();
  await prisma.$disconnect();
}
