/**
 * ق-560 — the till's sales of a month on a plan that counts them, in a real browser. Server, page
 * and suite are on the fifteenth of a month (helpers/mid-month.mjs).
 *
 *   1. with twenty sales left the dashboard says so, and its button leads to the larger plan;
 *   2. a month that filled yesterday is said at the till before a sale is begun; a new sale is
 *      refused with the plan that opens it, and the cart stays as it is;
 *   3. a sale made while the server is out of reach is kept, and written when it is back.
 *
 * Run: pnpm till-month:browser
 */
import "./helpers/mid-month.mjs";
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { putOnPlan } from "./helpers/plan-change.js";
import { shopCounter } from "./helpers/shop-counter.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `month${Date.now().toString(36)}`;
const digits = new Intl.NumberFormat("ar-IQ-u-nu-latn");
const { dbUrl, prisma } = await testDatabase();
const clock = new URL("./helpers/mid-month.mjs", import.meta.url).href;
const env = { NODE_OPTIONS: `--import=${clock}` };
const { web, base } = startWebServer({ port: 3340, dbUrl, env });

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const shop = await shopCounter(prisma, base, runId);
  browser = shop.browser;
  const { page, store, errors, cup, at, scan, till } = shop;
  await page.context().clock.install({ time: new Date() });
  await putOnPlan(prisma, store.id, "free");
  const yesterday = (count, tag) =>
    prisma.storeOrder.createMany({
      data: Array.from({ length: count }, (_, i) => ({
        ...{ storeId: store.id, orderNumber: `${tag}-${i}`, customerName: "زبون الكاشير" },
        ...{ subtotalIqd: 6000, totalIqd: 6000, source: "pos", status: "completed" },
        soldAt: new Date(Date.now() - 86_400_000),
      })),
    });
  const says = (where, text) => where.filter({ hasText: text }).waitFor();

  // ── 1. twenty are left ─────────────────────────────────────────────────────
  await yesterday(70, "A");
  await page.goto(`${base}/merchant/stores/${store.slug}/dashboard`);
  await says(at("till-month-near"), `بقيت للكاشير ${digits.format(20)} بيعة`);
  await at("till-month-raise").filter({ hasText: "ارفع إلى باقة 45" }).click();
  await page.waitForURL("**/dashboard/settings/subscription");
  const bar = at("entitlement-max_monthly_sales");
  await says(bar, `${digits.format(70)} من ${digits.format(90)}`);

  // ── 2. it filled yesterday ─────────────────────────────────────────────────
  await yesterday(20, "B");
  await page.goto(till);
  await says(at("till-month-closed"), `${digits.format(90)} بيعة`);
  await says(at("till-month-raise"), "ارفع إلى باقة 45");
  const pay = async () => {
    await page.keyboard.press("F2");
    await at("till-received").fill("6000");
    await at("till-confirm").click();
  };
  const written = () => prisma.posTicket.count({ where: { storeId: store.id } });
  await scan("CUP");
  await pay();
  await page.getByText("باقة 45 تفتحه الآن، والبيع فيها بلا حد").waitFor();
  assert.equal(await written(), 0);
  await page.keyboard.press("Escape");
  assert.equal(await at(`till-line-qty-${cup}`).inputValue(), "1", "the cart is as it was");

  // ── 3. out of reach, and back ──────────────────────────────────────────────
  const tickets = (url) => url.pathname.endsWith("/pos/tickets");
  await page.route(tickets, (route) => route.abort());
  await pay();
  await at("till-kept-number").waitFor();
  assert.equal(await written(), 0);
  await page.unroute(tickets);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  for (let tries = 0; tries < 50 && (await written()) === 0; tries += 1)
    await page.waitForTimeout(100);
  assert.equal(await written(), 1, "the sale that was kept is written");

  assert.deepEqual(errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "till-month-browser", ok: true }));
} finally {
  await browser?.close();
  await prisma.$disconnect();
  await killTree(web);
}
