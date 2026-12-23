/**
 * ق-473 — «أكّد ويه الزبون» on the merchant's phone.
 *
 *   1. «يحتاج متابعة» names the orders whose customer was not asked yet, and opens them.
 *   2. On the order: «لم يردّ» and «أكّد» are one press each; the page says the last word, how
 *      many times it came, and the order's record keeps every one.
 *   3. Back in the list the confirmed order is gone from «غير مؤكَّدة», the number with it; the
 *      filters list those who did not answer alone.
 *
 * Run: pnpm order-contact:browser
 */
import assert from "node:assert/strict";
import {
  merchantWithStore,
  phoneBrowser,
  signInMerchantOnPage,
} from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `word${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3367, dbUrl });
const SHOTS = process.env.SHOTS;

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const { store, email, password } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  const started = Date.now();
  const make = (number, status, minutesAgo, source = "storefront") =>
    prisma.storeOrder.create({
      data: {
        storeId: store.id,
        orderNumber: String(number),
        status,
        source,
        customerName: `زبون ${number}`,
        recipientPhone: `+964771${digits}`,
        shippingGovernorate: "Baghdad",
        shippingAddressLine1: "الكرادة، شارع ٦٢",
        subtotalIqd: 25000,
        totalIqd: 25000,
        createdAt: new Date(started - minutesAgo * 60_000),
        statusEvents: { create: { storeId: store.id, toStatus: "new", actorKind: "customer" } },
      },
    });
  await make(1001, "completed", 50);
  await make(1002, "processing", 40);
  await make(1003, "new", 30, "manual"); // written by the store itself: agreed on already
  await make(1004, "new", 20);

  const opened = await phoneBrowser();
  browser = opened.browser;
  const page = await opened.phone("merchant");
  await signInMerchantOnPage(page, base, email, password);
  await page.goto(`${base}/merchant/stores/${runId}/dashboard`);

  // ── 1. the alert, and where it leads ─────────────────────────────────────
  const bell = page.getByTestId("top-attention");
  await bell.waitFor();
  assert.match(await bell.innerText(), /3|٣/, "each order is counted once");
  await bell.click();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/contact-bell.png` });
  await page.getByRole("menuitem", { name: /طلبات لم تُؤكَّد مع الزبون\s*[2٢]/ }).click();
  const rows = page.getByTestId("order-row");
  const count = page.getByTestId("orders-count");
  await count.filter({ hasText: "عدد الطلبات: ٢" }).waitFor();
  await rows.nth(1).waitFor();
  assert.match(await rows.nth(0).innerText(), /1004[\s\S]*لم يُؤكَّد/);
  assert.match(await rows.nth(1).innerText(), /1002[\s\S]*لم يُؤكَّد/);
  assert.equal(await rows.count(), 2);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/contact-list.png` });

  // ── 2. on the order ──────────────────────────────────────────────────────
  await rows.nth(0).getByRole("button").click();
  const card = page.getByTestId("order-contact");
  await card.waitFor();
  const written = page.getByTestId("contact-event");
  const press = (mark) => page.getByTestId(`order-contact-press-${mark}`);
  assert.equal(await written.count(), 0);
  await press("no_answer").click();
  await written.nth(0).waitFor();
  await press("no_answer").click();
  await written.nth(1).waitFor();
  await card.getByText("عدد المرات: ٢").waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/contact-card.png` });
  await page.reload();
  await card.getByText("عدد المرات: ٢").waitFor();
  assert.equal(await press("no_answer").getAttribute("aria-pressed"), "true");
  await press("confirmed").click();
  await written.nth(2).waitFor();
  assert.match(await written.nth(2).innerText(), /أكّد الزبون[\s\S]*التاجر/);
  assert.ok(await press("confirmed").isDisabled(), "said once is said");
  await page.getByTestId("status-event").first().waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/contact-page.png`, fullPage: true });

  // ── 3. back in the list ──────────────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/orders/unconfirmed`);
  await count.filter({ hasText: "عدد الطلبات: ١" }).waitFor();
  await rows.first().waitFor();
  assert.match(await rows.first().innerText(), /1002/);
  await page.getByRole("button", { name: "غير مؤكَّدة ١" }).waitFor();
  await page.getByRole("button", { name: "الكل ٤" }).click();
  await rows.nth(3).waitFor();
  assert.match(await rows.nth(0).innerText(), /1004[\s\S]*أكّد الزبون/);
  assert.doesNotMatch(await rows.nth(1).innerText(), /أكّد|يُؤكَّد/, "the store wrote it itself");
  await page.getByTestId("orders-filters").click();
  await page.getByTestId("orders-board-contact").selectOption("no_answer");
  await page.getByTestId("orders-empty").waitFor();
  await page.getByTestId("orders-board-contact").selectOption("confirmed");
  await count.filter({ hasText: "عدد الطلبات: ١" }).waitFor();
  await rows.first().waitFor();
  assert.match(await rows.first().innerText(), /1004/);

  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "order-contact browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
