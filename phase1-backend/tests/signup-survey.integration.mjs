/**
 * Ideas study ع-14 — the short survey before signup:
 *
 *   the landing form may send three optional answers with the registration — the business type
 *   (one of the ل-7 list), where the merchant sells today (any of a fixed set), and the orders a
 *   month (one band). The business type prefills the store's market profile; the other two are
 *   kept on the merchant and shown to the platform owner beside a pending application. A
 *   registration without them is what it was; an answer outside its list is refused (422) and
 *   creates nothing.
 *
 * Run: pnpm signup-survey:test
 */
import assert from "node:assert/strict";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `survey${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "signup-survey-test-secret-only-not-for-production"
);
const phone = (n) => `077${n}${String(Date.now()).slice(-7)}`;
const form = (tag, n, extra = {}) => ({
  businessName: `نشاط ${tag}`,
  storeName: `متجر ${tag}`,
  storeSlug: `${testId}-${tag}`,
  ownerName: "صاحب المتجر",
  phone: phone(n),
  email: `${testId}.${tag}@codiq.test`,
  password: "SurveyPass!2026Strong",
  ...extra,
});
const register = (body) => request("/public/merchants/register", { method: "POST", body });
const setMode = (token, mode) =>
  request("/platform/settings/registration", { method: "PUT", token, body: { mode } });

const owner = await platformOwnerToken(request, testId);
try {
  // 1. no survey: the registration is what it was.
  const plain = await register(form("plain", 1));
  assert.equal(plain.status, 201, JSON.stringify(plain.payload));
  const plainStore = await prisma.store.findUnique({ where: { slug: `${testId}-plain` } });
  assert.equal(plainStore.businessType, null);
  const plainMerchant = await prisma.merchant.findUnique({
    where: { email: `${testId}.plain@codiq.test` },
  });
  assert.deepEqual(plainMerchant.signupChannels, []);
  assert.equal(plainMerchant.signupMonthlyOrders, null);

  // 2. a wrong answer is refused and creates nothing.
  const wrong = [
    { businessType: "تجارة سلاح" },
    { salesChannels: ["instagram", "telegraph"] },
    { salesChannels: "instagram" },
    { monthlyOrders: "a lot" },
  ];
  for (const [i, extra] of wrong.entries()) {
    const refused = await register(form(`bad${i}`, 2, extra));
    assert.equal(
      refused.status,
      422,
      `${JSON.stringify(extra)}: ${JSON.stringify(refused.payload)}`
    );
    const made = await prisma.store.count({ where: { slug: `${testId}-bad${i}` } });
    assert.equal(made, 0, "nothing is created");
  }

  // 3. the survey, while applications wait for the owner.
  assert.equal((await setMode(owner, "manual")).status, 200);
  const answered = await register(
    form("survey", 3, {
      businessType: "عطور",
      salesChannels: ["instagram", "whatsapp", "instagram"],
      monthlyOrders: "51-300",
    })
  );
  assert.equal(answered.status, 201, JSON.stringify(answered.payload));
  const store = await prisma.store.findUnique({ where: { slug: `${testId}-survey` } });
  assert.equal(store.businessType, "عطور", "the business type prefills the market profile");
  const queue = await request("/platform/merchants/registration-requests?limit=100", {
    token: owner,
  });
  assert.equal(queue.status, 200, JSON.stringify(queue.payload));
  const mine = queue.payload.requests.find((row) => row.email === `${testId}.survey@codiq.test`);
  assert.ok(mine, "the application waits in the queue");
  assert.deepEqual(mine.signupChannels, ["instagram", "whatsapp"], "a repeat is kept once");
  assert.equal(mine.signupMonthlyOrders, "51-300");
  assert.equal(mine.stores[0].businessType, "عطور");

  console.log("ع-14 signup survey: all checks passed");
} finally {
  await setMode(owner, "auto");
  server.close();
  await prisma.$disconnect();
}
