/**
 * ق-472 — the merchant's orders list on a small phone (360×640), left open while orders come.
 *
 *   1. The first order is in sight without scrolling; the filters stand behind one button, and
 *      what is done with ticked orders shows only once one is ticked.
 *   2. The number of orders is the view's own, and it says how many of them are on screen.
 *   3. A new order joins the top by itself, with a notice and a mark; the numbers follow.
 *   4. Further down nothing moves: the notice says it, and a press brings it.
 *   5. In a view that does not list new orders, the notice leads to them.
 *
 * Run: pnpm orders-list:browser
 */
import assert from "node:assert/strict";
import { merchantOnPhone } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `olist${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3366, dbUrl });
const SHOTS = process.env.SHOTS;

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId });
  const { store, page } = opened;
  browser = opened.browser;
  const started = Date.now();
  const order = (number, status, createdAt) => ({
    storeId: store.id,
    orderNumber: String(number),
    status,
    source: "storefront",
    customerName: `زبون ${number}`,
    shippingGovernorate: "Baghdad",
    subtotalIqd: 25000,
    totalIqd: 25000,
    createdAt,
  });
  const earlier = Array.from({ length: 30 }, (_, i) => {
    const status = i >= 27 ? "new" : i >= 23 ? "processing" : "completed";
    return order(1001 + i, status, new Date(started - (31 - i) * 60_000));
  });
  await prisma.storeOrder.createMany({ data: earlier });
  const arrives = (number) => prisma.storeOrder.create({ data: order(number, "new", new Date()) });

  await page.setViewportSize({ width: 360, height: 640 });
  const list = `${base}/merchant/stores/${runId}/dashboard/orders`;
  await page.goto(list);
  const rows = page.getByTestId("order-row");
  await rows.first().waitFor();
  const count = page.getByTestId("orders-count");
  await count.waitFor();

  // ── 1. the first order in sight, the filters behind one button ───────────
  assert.match(await rows.first().innerText(), /1030/);
  const box = await rows.first().boundingBox();
  assert.ok(box.y + box.height <= 640, `the first order ends at ${box.y + box.height} of 640`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/list.png` });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  assert.ok(overflow <= 0, "the page itself does not slide sideways");
  const governorate = page.getByTestId("orders-board-governorate");
  assert.equal(await governorate.count(), 0);
  await page.getByTestId("orders-filters").click();
  await governorate.waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/filters.png`, fullPage: true });
  await page.getByRole("button", { name: "اعرض النتائج" }).click();
  await governorate.waitFor({ state: "detached" });
  const bulk = page.getByTestId("orders-bulk-bar");
  assert.equal(await bulk.count(), 0);
  await page.getByTestId("order-select-1030").check();
  await bulk.getByTestId("orders-print-label").waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/ticked.png` });
  await page.getByTestId("order-select-1030").uncheck();
  await bulk.waitFor({ state: "detached" });

  // ── 2. the view's own number ─────────────────────────────────────────────
  assert.equal(await count.innerText(), "عدد الطلبات: ٣٠ · ظهر ٢٥ من ٣٠");
  await page.getByRole("button", { name: "بحاجة لإجراء ٧" }).click();
  await count.filter({ hasText: "عدد الطلبات: ٧" }).waitFor();
  // The number changes before the rows do: first the old page of rows goes, then the seven come.
  await rows.nth(7).waitFor({ state: "detached" });
  await rows.nth(6).waitFor();
  assert.equal(await rows.count(), 7);
  await page.getByRole("button", { name: "الكل ٣٠" }).click();
  await count.filter({ hasText: "عدد الطلبات: ٣٠" }).waitFor();
  // And back: an order made before these rows are here would come among them, not after them.
  await rows.nth(24).waitFor();

  // ── 3. a new order comes by itself ───────────────────────────────────────
  const notice = page.getByTestId("orders-arrived");
  assert.equal(await notice.count(), 0);
  await arrives(1031);
  await rows.filter({ hasText: "1031" }).waitFor({ timeout: 40_000 });
  await notice.getByText("وصل طلب جديد").waitFor();
  assert.match(await rows.first().innerText(), /1031[\s\S]*وصل الآن/);
  await count.filter({ hasText: "عدد الطلبات: ٣١" }).waitFor();
  await page.getByRole("button", { name: "جديدة ٤" }).waitFor();
  assert.equal(await rows.count(), 26, "the rows that were on screen stay");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/arrived.png` });
  // The press reads the list again: the two below are made after that read, not during it.
  const readAgain = page.waitForResponse(/\/orders\?.*limit=/);
  await notice.getByRole("button").click();
  await notice.waitFor({ state: "detached" });
  await readAgain;

  // ── 4. further down nothing moves ────────────────────────────────────────
  // He comes back to the page: it looks at once, without waiting for its turn.
  const comesBack = () =>
    page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await rows.nth(15).scrollIntoViewIfNeeded();
  await page.waitForTimeout(700); // the press above scrolls smoothly to the top first
  await rows.nth(15).scrollIntoViewIfNeeded();
  const stood = (await rows.nth(15).boundingBox()).y;
  await arrives(1032);
  await arrives(1033);
  await comesBack();
  await notice.getByText("وصل طلبان جديدان").waitFor();
  assert.equal(await rows.filter({ hasText: "1033" }).count(), 0);
  assert.ok(Math.abs((await rows.nth(15).boundingBox()).y - stood) < 70, "it stays in place");
  await notice.getByRole("button").click();
  await rows.filter({ hasText: "1033" }).waitFor();
  await page.waitForFunction(() => window.scrollY < 5);
  assert.match(await rows.first().innerText(), /1033/);

  // ── 5. from a view without new orders ────────────────────────────────────
  await page.getByRole("button", { name: /^مكتملة/ }).click();
  await count.filter({ hasText: "عدد الطلبات: ٢٣" }).waitFor();
  await arrives(1034);
  await comesBack();
  await notice.getByText("وصل طلب جديد").waitFor();
  await notice.getByRole("button").click();
  await rows.filter({ hasText: "1034" }).waitFor();
  await count.filter({ hasText: "عدد الطلبات: ٧" }).waitFor();

  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "orders-list browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
