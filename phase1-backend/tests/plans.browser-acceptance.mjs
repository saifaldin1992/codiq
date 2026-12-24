/**
 * ق-503, ق-504 in a real browser: what the plans cost, and the word before a store stops.
 *
 *   1. «أسعار الباقات» has a page: every published plan with its own numbers, by the month and by
 *      the year; its button opens the sign-up page with that plan; a computer also has the table;
 *   2. a merchant at eighty in the hundred reads it over his dashboard, and «ارفع باقتك» takes him
 *      to «باقتي واشتراكي», where the bar says the count and the plan after his is asked for;
 *   3. a refusal stays under its button; at the limit the notice says the store has stopped, and a
 *      merchant far from his limit sees nothing.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import {
  merchantWithStore,
  phoneBrowser,
  signInMerchantOnPage,
} from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `plans${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3383, dbUrl });
const digits = new Intl.NumberFormat("ar-IQ");
const says = async (place, words) => {
  const text = (await place.innerText()).replace(/\s+/g, " ");
  assert.ok(text.includes(words), `«${words}» in: ${text}`);
};
const onePhoneWide = async (page, where) =>
  assert.deepEqual(
    await page.evaluate(() => [window.innerWidth, document.documentElement.scrollWidth]),
    [390, 390],
    `${where} is as wide as the phone`
  );

/** `count` of this month's orders in the store, written straight in. */
let written = 0;
const addOrders = (storeId, count) =>
  prisma.storeOrder.createMany({
    data: Array.from({ length: count }, () => ({
      storeId,
      orderNumber: `P-${(written += 1)}`,
      customerName: "زبون",
      subtotalIqd: 5000,
      totalIqd: 5000,
      source: "storefront",
      status: "completed",
    })),
  });

async function prices(session) {
  const { plans } = await (await fetch(`${base}/api/public/plans`)).json();
  const paid = plans.filter((plan) => ["starter", "growth", "pro"].includes(plan.code));
  const page = await session.phone("visitor");
  await page.goto(`${base}/pricing`);
  await page.getByRole("heading", { level: 1, name: "أسعار الباقات" }).waitFor();
  const card = (plan) => page.getByTestId(`landing-plan-${plan.code}`);
  for (const plan of paid) {
    await card(plan).waitFor();
    await says(card(plan), `${digits.format(plan.monthlyPriceIqd)} د.ع في الشهر`);
    await says(card(plan), `${digits.format(plan.limits.max_monthly_orders)} طلب في الشهر`);
    await says(card(plan), `${digits.format(plan.limits.max_products)} منتج`);
  }
  assert.equal(await page.locator("[data-recommended=true]").count(), 1, "one plan is recommended");
  assert.equal(await page.getByTestId("plan-comparison").isVisible(), false, "no table on a phone");
  await onePhoneWide(page, "«أسعار الباقات»");

  await page.getByRole("button", { name: /سنوي/ }).click();
  for (const plan of paid) {
    assert.equal(plan.annualPriceIqd, plan.monthlyPriceIqd * 9, "three months of the year free");
    await says(card(plan), `${digits.format(plan.annualPriceIqd)} د.ع في السنة`);
    await says(card(plan), `بدل ${digits.format(plan.monthlyPriceIqd * 12)} د.ع`);
  }
  await page.getByTestId("plan-cta-starter").click();
  await page.waitForURL("**/signup?plan=starter");

  const wide = await session.browser.newPage({ viewport: { width: 1280, height: 900 } });
  await wide.goto(`${base}/pricing`);
  await says(wide.getByTestId("plan-row-orders"), digits.format(1500));
  await says(wide.getByTestId("plan-row-commission"), "بلا عمولة");
  await wide.close();
}

async function onStarter(storeId) {
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: storeId } });
  const plan = await prisma.plan.findUniqueOrThrow({
    where: { code: "starter" },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
  await prisma.merchantSubscription.updateMany({
    where: { merchantId, status: "active" },
    data: { planId: plan.id, planVersionId: plan.versions[0].id, endsAt: null },
  });
  return plan.versions[0].limits.max_monthly_orders;
}

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const session = await phoneBrowser();
  browser = session.browser;
  await prices(session);

  // ── 2. eighty in the hundred ───────────────────────────────────────────────
  const phone = `+9647${String(Date.now()).slice(-9)}`;
  const { email, password, store } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone,
  });
  const page = await session.phone("merchant");
  await signInMerchantOnPage(page, base, email, password);
  const limit = await onStarter(store.id);
  const near = limit * 0.8;
  await addOrders(store.id, near - 1);
  const home = `${base}/merchant/stores/${store.slug}/dashboard`;
  const read = page.waitForResponse((answer) => answer.url().endsWith("/availability/notices"));
  await page.goto(home);
  await read;
  await page.getByRole("heading", { level: 1 }).first().waitFor();
  assert.equal(await page.getByTestId("availability-banner").count(), 0, "nothing under eighty");

  await addOrders(store.id, 1);
  await page.reload();
  const notice = page.getByTestId("order-limit-near");
  await notice.waitFor();
  await says(notice, `وصلت إلى ${digits.format(80)}٪ من طلبات هذا الشهر`);
  await says(notice, `بقي لك ${digits.format(limit - near)}`);
  await onePhoneWide(page, "the dashboard under the notice");
  await notice.getByRole("button", { name: "ارفع باقتك" }).click();
  await page.waitForURL("**/dashboard/settings/subscription");
  await says(
    page.getByTestId("entitlement-max_monthly_orders"),
    `${digits.format(near)} من ${digits.format(limit)}`
  );
  await page.getByTestId("plan-comparison").waitFor();
  await onePhoneWide(page, "«باقتي واشتراكي»");

  // ── the plan after his, asked for once ─────────────────────────────────────
  await page.getByTestId("next-plan-open").click();
  const raise = page.getByTestId("plan-cta-growth");
  await says(raise, "ارفع إلى النمو");
  await raise.click();
  await page.locator("[data-sonner-toast]").filter({ hasText: "أُرسل طلبك" }).waitFor();
  await raise.click();
  await page.getByTestId("landing-plan-growth").getByRole("alert").waitFor();
  const asked = await prisma.planUpgradeRequest.count({
    where: { merchantId: (await prisma.store.findUnique({ where: { id: store.id } })).merchantId },
  });
  assert.equal(asked, 1, "one request waits for the owner");

  // ── 3. the limit itself ────────────────────────────────────────────────────
  await addOrders(store.id, limit - near);
  await page.goto(`${home}/orders`);
  const stopped = page.getByTestId("order-limit-reached");
  await stopped.waitFor();
  await says(stopped, "وصلت إلى حد طلبات هذا الشهر، ومتجرك لا يستقبل طلبات جديدة");
  await stopped.getByRole("button", { name: "ارفع باقتك" }).waitFor();

  assert.deepEqual(session.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "plans-browser", ok: true }));
} finally {
  await browser?.close();
  await prisma.$disconnect();
  await killTree(web);
}
