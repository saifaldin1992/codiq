/**
 * ق-503, ق-504 in a real browser: what the plans cost, and the word before a store stops.
 *
 *   1. «أسعار الباقات» has a page: every published plan with its own numbers, by the month and by
 *      the year; its button opens the sign-up page with that plan; a computer also has the table;
 *   2. a merchant at eighty in the hundred reads it over his dashboard, and «ارفع باقتك» takes him
 *      to «باقتي واشتراكي», where the bar says the count and the plan after his is asked for;
 *   3. a refusal stays under its button; at the limit the notice says the store has stopped, and a
 *      merchant far from his limit sees nothing.
 *   4. what the free plan shuts cannot be pressed on its screen; the rest of the screen works.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import {
  merchantWithStore,
  phoneBrowser,
  signInMerchantOnPage,
} from "./helpers/browser-session.mjs";
import { putOnPlan } from "./helpers/plan-change.js";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { UNLIMITED } from "../../shared/plans/limits.ts";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `plans${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3383, dbUrl });
const digits = new Intl.NumberFormat("ar-IQ-u-nu-latn");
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
  const paid = plans.filter((plan) => ["growth", "pro"].includes(plan.code));
  const page = await session.phone("visitor");
  await page.goto(`${base}/pricing`);
  await page.getByRole("heading", { level: 1, name: "أسعار الباقات" }).waitFor();
  const card = (plan) => page.getByTestId(`landing-plan-${plan.code}`);
  for (const plan of paid) {
    await card(plan).waitFor();
    await says(card(plan), `${digits.format(plan.monthlyPriceIqd)} د.ع في الشهر`);
    const { max_monthly_orders: orders, max_products: products } = plan.limits;
    await says(card(plan), orders < UNLIMITED ? `${digits.format(orders)} طلب` : "طلبات بلا حد");
    await says(
      card(plan),
      products < UNLIMITED ? `${digits.format(products)} منتج` : "منتجات بلا حد"
    );
    await says(card(plan), `${digits.format(plan.limits.max_monthly_codes)} رمز تأكيد في الشهر`);
    const sales = plan.limits.max_monthly_sales; // ق-560
    const till = `${digits.format(sales)} بيعة على الكاشير في الشهر`;
    await says(card(plan), sales < UNLIMITED ? till : "كاشير بلا حد");
  }
  const agreed = page.getByTestId("landing-plan-custom");
  await says(agreed, `من ${digits.format(150_000)}`);
  await says(agreed, "كل ميزات باقة 85");
  await says(page.locator("main"), "رموز الباقة أقل من طلباتها");
  assert.equal(await page.locator("[data-recommended=true]").count(), 1, "one plan is recommended");
  assert.equal(await page.getByTestId("plan-comparison").isVisible(), false, "no table on a phone");
  await onePhoneWide(page, "«أسعار الباقات»");

  await page.getByRole("button", { name: /سنوي/ }).click();
  for (const plan of paid) {
    assert.equal(plan.annualPriceIqd, plan.monthlyPriceIqd * 8, "four months of the year free");
    await says(card(plan), `${digits.format(plan.annualPriceIqd)} د.ع في السنة`);
    await says(card(plan), `بدل ${digits.format(plan.monthlyPriceIqd * 12)} د.ع`);
  }
  await page.getByTestId("plan-cta-growth").click();
  await page.waitForURL("**/signup?plan=growth");

  const wide = await session.browser.newPage({ viewport: { width: 1280, height: 900 } });
  await wide.goto(`${base}/pricing`);
  await says(wide.getByTestId("plan-row-orders"), digits.format(1600));
  await says(wide.getByTestId("plan-row-commission"), "بلا عمولة");
  await wide.close();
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
  const { max_monthly_orders: limit } = await putOnPlan(prisma, store.id, "growth");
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
  const raise = page.getByTestId("plan-cta-pro");
  await says(raise, "ارفع إلى باقة 85");
  await raise.click();
  await page.locator("[data-sonner-toast]").filter({ hasText: "أُرسل طلبك" }).waitFor();
  await raise.click();
  await page.getByTestId("landing-plan-pro").getByRole("alert").waitFor();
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

  // ── 4. shut on the free plan is shut on the screen, and what is not shut stays ──
  await putOnPlan(prisma, store.id, "free");
  await page.goto(`${home}/customers/abandoned-carts`);
  await page.getByTestId("plan-gate-abandoned_cart").waitFor();
  assert.equal(await page.getByTestId("abandoned-enable").isDisabled(), true, "the reminder");
  assert.equal(await page.getByTestId("abandoned-refresh").isEnabled(), true, "his own carts");

  assert.deepEqual(session.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "plans-browser", ok: true }));
} finally {
  await browser?.close();
  await prisma.$disconnect();
  await killTree(web);
}
