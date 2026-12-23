/**
 * ق-451, ق-457 in a real browser — the four money screens as the owner approved them.
 *
 *   1. The merchant's home on a phone: the balance is there once, before any scrolling; on a
 *      desktop no number of «مؤشرات رئيسية» leaves its card.
 *   2. «نقد التوصيل»: the amount is at the top; each company is a card on a phone and a row of
 *      the table on a desktop.
 *   3. «التسويات»: that is its name in the menu; two number cards to a line on a phone; the words
 *      a merchant knows; and a lost connection is told once, by the bar.
 *   4. The owner: two number cards to a line on a phone; the first month's tick is offered only
 *      with a plan chosen, and is gone once the plan has changed; no builder's words.
 *
 * Run: pnpm money-screens:browser
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import {
  merchantWithStore,
  phoneBrowser,
  registerOwner,
  signInMerchantOnPage,
  signInPage,
} from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `money${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({
  port: 3362,
  dbUrl,
  env: { CODIQ_ALLOW_OWNER_REGISTRATION: "true" },
});
const DESKTOP = { width: 1280, height: 900 };
const COURIERS = ["شركة النخيل للتوصيل", "شركة دجلة للتوصيل السريع"];
/** Words of the people who build the platform, not of those who use it. */
const BUILDERS = /UUID|المرحلة \d|25أ|مرحلة الفوترة|\(صافي\)|القيود/;

const boxOf = (locator) => locator.evaluate((node) => node.getBoundingClientRect().toJSON());
const sideways = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Two number cards to a line, none wider than its place. */
async function twoToALine(cards) {
  const [first, second, third] = await Promise.all([0, 1, 2].map((at) => boxOf(cards.nth(at))));
  assert.equal(first.top, second.top, "the first two share a line");
  assert.ok(third.top > first.top, "…and the third starts the next");
}
const noneSpills = (cards) =>
  cards.evaluateAll((nodes) =>
    nodes
      .flatMap((node) => [node, ...node.querySelectorAll("p")])
      .filter((node) => node.scrollWidth > node.clientWidth + 1)
      .map((node) => node.textContent)
  );

const pictures = process.env.CODIQ_TEST_ARTIFACTS_DIR;
const picture = async (page, name) =>
  pictures && page.screenshot({ path: `${pictures}/money-${name}.png`, fullPage: true });

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const { email, password, store } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  const { createTypedSession } = await import("../src/auth/identity.ts");
  const token = await createTypedSession("merchant", store.merchantId, store.id);
  for (const [index, courierName] of [...COURIERS, COURIERS[0]].entries()) {
    const order = await prisma.storeOrder.create({
      data: {
        storeId: store.id,
        orderNumber: `${runId}-${index}`,
        status: "new",
        source: "storefront",
        customerName: "زبون التجربة",
        viaMarket: true,
        subtotalIqd: 12_345_000,
        deliveryFeeIqd: 5_000,
        totalIqd: 12_350_000,
      },
    });
    for (const [at, toStatus] of [
      "processing",
      "preparation",
      "out_for_delivery",
      "completed",
    ].entries()) {
      const moved = await fetch(
        `${base}/api/merchant/stores/${store.slug}/orders/${order.id}/status`,
        {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
          body: JSON.stringify({
            toStatus,
            expectedVersion: at + 1,
            ...(toStatus === "out_for_delivery" ? { courierName } : {}),
          }),
        }
      );
      assert.equal(moved.status, 200, `${toStatus}: ${await moved.text()}`);
    }
  }

  const session = await phoneBrowser();
  browser = session.browser;
  const phone = await session.phone("merchant");
  await signInMerchantOnPage(phone, base, email, password);
  const dashboard = `${base}/merchant/stores/${store.slug}/dashboard`;

  // ---------- 1. the home ----------
  await phone.goto(dashboard);
  await phone.getByTestId("home-period-indicators").waitFor();
  assert.equal(await phone.getByText("عليك لـ Codiq").count(), 1, "the balance is there once");
  await picture(phone, "home-phone");
  const balance = await boxOf(phone.getByTestId("home-balance"));
  assert.ok(balance.bottom < 664, `…and seen before scrolling (${Math.round(balance.bottom)}px)`);
  await phone.getByTestId("home-balance").getByRole("button").click();
  await phone.waitForURL("**/orders/settlements");
  const desk = await signInPage(browser, base, {
    path: "/merchant/login",
    email,
    password,
    landing: "**/merchant/stores/**",
    viewport: DESKTOP,
  });
  await desk.goto(dashboard);
  const indicators = desk.getByTestId("home-period-indicators").getByTestId(/^home-kpi-/);
  await indicators.first().waitFor();
  await picture(desk, "home-desk");
  assert.deepEqual(await noneSpills(indicators), [], "every number stays inside its card");

  // ---------- 2. the couriers' cash ----------
  await phone.goto(`${dashboard}/orders/delivery`);
  const held = phone.getByTestId("held-total");
  await held.waitFor();
  await picture(phone, "delivery-phone");
  assert.ok((await boxOf(held)).bottom < 664 / 2, "the amount is in the top half of the phone");
  const cards = phone.getByTestId("courier-card");
  assert.equal(await cards.count(), 2, "a card for each company");
  assert.ok(await cards.first().isVisible());
  assert.ok(!(await phone.getByTestId("courier-table").isVisible()), "…in place of the table");
  assert.ok((await sideways(phone)) <= 0, "nothing runs off the side");
  await desk.goto(`${dashboard}/orders/delivery`);
  await desk.getByTestId("courier-table").waitFor();
  await picture(desk, "delivery-desk");
  assert.ok(!(await desk.getByTestId("courier-card").first().isVisible()), "a table on a desktop");

  // ---------- 3. the settlements ----------
  await phone.goto(`${dashboard}/orders/settlements`);
  await phone.getByTestId("merchant-finance-entry").first().waitFor();
  const totals = phone.getByTestId("finance-totals").locator(":scope > *");
  await picture(phone, "settlements-phone");
  await twoToALine(totals);
  assert.deepEqual(await noneSpills(totals), []);
  const said = await phone.locator("main").innerText();
  assert.doesNotMatch(said, BUILDERS);
  assert.match(said, /آخر الحركات/);
  assert.match(said, /بعد الإرجاع/);
  assert.match(said, /مكتمل/);
  assert.doesNotMatch(await desk.locator("body").innerText(), /المحفظة والتسويات/, "the menu");
  // The page is here; what it reads is not. The bar says why, the cards only that it is missing.
  await phone.route("**/api/**", (route) => route.abort("internetdisconnected"));
  await phone.reload();
  await phone.getByTestId("connection-bar").waitFor();
  await phone.waitForTimeout(500);
  await picture(phone, "offline-phone");
  const offline = await phone.locator("body").innerText();
  assert.equal(offline.split("لا اتصال بالخادم").length - 1, 1, "why, once");

  // ---------- 4. the owner ----------
  await registerOwner(base, `${runId}.owner@codiq.test`, "MoneyScreens!2026Strong");
  const owner = await signInPage(browser, base, {
    path: "/platform/login",
    email: `${runId}.owner@codiq.test`,
    password: "MoneyScreens!2026Strong",
    landing: "**/platform/dashboard",
    viewport: { width: 390, height: 844 },
  });
  await owner.goto(`${base}/platform/dashboard/commissions`);
  await owner.getByTestId(`finance-merchant-${email}`).waitFor();
  const sums = owner.getByTestId("finance-totals").locator(":scope > *");
  await picture(owner, "owner-phone");
  await twoToALine(sums);
  assert.deepEqual(await noneSpills(sums), []);
  assert.doesNotMatch(await owner.locator("main").innerText(), BUILDERS);
  assert.equal(await owner.getByPlaceholder(/UUID/).count(), 0);

  await owner.goto(`${base}/platform/dashboard/subscriptions`);
  const row = owner.getByTestId(`subscription-row-${email}`);
  await row.waitFor();
  assert.doesNotMatch(await owner.locator("main").innerText(), BUILDERS);
  const tick = row.getByTestId("payment-received");
  assert.equal(await tick.count(), 0, "no plan chosen, nothing to ask");
  const [cheap, dear] = await prisma.plan.findMany({
    where: { isActive: true, monthlyPriceIqd: { gt: 0 } },
    orderBy: { monthlyPriceIqd: "asc" },
  });
  const choose = (code) => row.getByTestId("subscription-plan-select").selectOption(code);
  await choose(cheap.code);
  await tick.check();
  await picture(owner, "owner-plan-phone");
  await row.getByTestId("subscription-plan-move").click();
  await owner.getByTestId("confirm-accept").click();
  await owner.getByTestId("subscription-notice").waitFor();
  await tick.waitFor({ state: "detached" });
  await choose(dear.code);
  assert.equal(await tick.isChecked(), false, "a month paid once is not carried to the next plan");
  await row.getByTestId("subscription-plan-cancel").click();
  await tick.waitFor({ state: "detached" });
  assert.equal(await row.getByTestId("subscription-plan-select").inputValue(), cheap.code);
  assert.ok((await sideways(owner)) <= 0, "nothing runs off the side");

  assert.deepEqual(session.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "money-screens-browser", status: "passed" }));
} finally {
  await browser?.close();
  await prisma.$disconnect();
  await killTree(web);
}
