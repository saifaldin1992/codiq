/**
 * ق-513, ق-514 — the merchant's rounds of his dashboard, at 360 px and on a wide screen:
 *   • the first product and the first customer are seen before any scrolling;
 *   • a return carries its customer's number, one press from a call, before he decides;
 *   • a market product past the first page is found by its name;
 *   • a price brought to zero asks first; turned back, nothing is saved;
 *   • a panel whose reading failed says so, and reads again on a press;
 *   • two presses add one delivery company;
 *   • an open list of the bar closes on a press outside it and on Escape, and the order is first
 *     among what is added from there;
 *   • the actions on a message are as large as a finger.
 *
 * Run: pnpm merchant-rounds:browser
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { merchantWithListedStore } from "./helpers/market-store.mjs";
import { phoneBrowser, signInMerchantOnPage } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { completedOrder, stockedShelf } from "./helpers/store-shelf.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `rounds${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const PASSWORD = "ClientReview!2026Strong";
const PHONE = "+9647701112233";
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3387, dbUrl });
const SHOTS = process.env.SHOTS;
const DAY = 86_400_000;

/** What each unread panel is on, and what it reads. */
const PANELS = [
  ["/products/market-deals", "**/market-campaigns*"],
  ["/products/market-reels", "**/market-reels*"],
  ["/settings/market", "**/market-profile*"],
  ["/settings/config", "**/config*"],
  ["/orders/support-tickets", "**/support-tickets?*"],
  ["/account/sessions-devices", "**/auth/sessions"],
  ["", "**/orders/cod-reconciliation*"],
];

async function checkUnread(page, desk) {
  const wrong = [];
  for (const [path, reads] of PANELS) {
    await page.route(reads, (route) =>
      route.request().resourceType() === "document" ? route.continue() : route.abort()
    );
    await page.goto(`${desk}${path}`);
    const unread = page.getByTestId("panel-not-read").first();
    const said = await unread.waitFor({ timeout: 6_000 }).then(
      () => true,
      () => false
    );
    if (said && SHOTS)
      await page.screenshot({ path: `${SHOTS}/unread${path.replaceAll("/", "-")}.png` });
    await page.unroute(reads);
    if (!said) {
      wrong.push(`${path}: silent`);
      continue;
    }
    await page.locator("main").getByRole("button", { name: "أعد المحاولة" }).first().click();
    await unread.waitFor({ state: "detached", timeout: 6_000 }).catch(() => wrong.push(path));
  }
  assert.deepEqual(wrong, []);
}

/** The top of the first thing the page was opened for, on the screen as it opens. */
async function checkFirstSeen(page, desk) {
  for (const [path, first, by] of [
    ["/products", page.locator("article").first(), 400],
    ["/customers", page.getByTestId("customer-row").first(), 500],
  ]) {
    await page.goto(`${desk}${path}`);
    await first.waitFor();
    await page.waitForLoadState("networkidle");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/first${path.replace("/", "-")}.png` });
    const { y } = await first.boundingBox();
    assert.ok(y < by, `${path}: the first one starts at ${Math.round(y)}`);
  }
}

async function checkReturn(page, desk) {
  await page.goto(`${desk}/orders/returns`);
  const call = page.getByTestId("return-call");
  await call.waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/return.png` });
  assert.equal(await call.getAttribute("href"), `tel:${PHONE}`);
  const decide = page.getByRole("button", { name: "وافق وأرجِع" });
  const [callAt, decideAt] = [await call.boundingBox(), await decide.boundingBox()];
  assert.ok(callAt.y < decideAt.y, "the call stands before the decision");
  assert.ok(callAt.height >= 44, `a finger's size: ${callAt.height}`);
}

async function checkMarketSearch(page, desk) {
  await page.goto(`${desk}/products/market`);
  await page.getByText("عطر رقم 30", { exact: true }).waitFor();
  assert.equal(await page.getByText("عطر رقم 2", { exact: true }).count(), 0, "past the page");
  await page.getByTestId("market-catalog-search").fill("SH-2");
  await page.getByText("عطر رقم 2", { exact: true }).waitFor();
  assert.equal(await page.getByText("عطر رقم 30", { exact: true }).count(), 0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/market-search.png` });
  await page.getByTestId("market-catalog-search").fill("لا شيء بهذا الاسم");
  await page.getByText("لا منتج باسم «لا شيء بهذا الاسم».").waitFor();
}

async function checkZeroPrice(page, desk, product) {
  await page.goto(`${desk}/products`);
  const card = page.locator("article").filter({ hasText: product.name }).first();
  await card.getByRole("button", { name: "تعديل" }).click();
  await page.getByLabel(/السعر/).first().fill("0");
  await page.getByRole("button", { name: "حفظ", exact: true }).click();
  const dialog = page.getByRole("dialog").or(page.getByRole("alertdialog"));
  await dialog.waitFor({ timeout: 5_000 });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/zero.png` });
  assert.ok((await dialog.innerText()).includes(product.name), "the question names the product");
  await page.getByTestId("confirm-cancel").click();
  await dialog.waitFor({ state: "detached" });
  const stored = async () =>
    (await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).priceIqd;
  assert.equal(await stored(), product.priceIqd, "turned back: the price is as it was");
  await page.getByRole("button", { name: "حفظ", exact: true }).click();
  await page.getByTestId("confirm-accept").click();
  await dialog.waitFor({ state: "detached" });
  await page.waitForLoadState("networkidle");
  assert.equal(await stored(), 0, "accepted: it is saved");
}

async function checkTwoPresses(page, desk, storeId) {
  await page.goto(`${desk}/settings/couriers`);
  const form = page.getByTestId("courier-form");
  await form.getByRole("textbox").first().fill("شركة السريع");
  let sent = 0;
  await page.route("**/couriers", async (route) => {
    if (route.request().method() === "POST") {
      sent += 1;
      await new Promise((done) => setTimeout(done, 400));
    }
    return route.continue();
  });
  await page.getByTestId("courier-save").evaluate((button) => {
    button.click();
    setTimeout(() => button.click(), 100);
  });
  await page.getByTestId("courier-row").first().waitFor();
  await page.waitForTimeout(1_000);
  await page.unroute("**/couriers");
  assert.deepEqual([sent, await prisma.storeCourier.count({ where: { storeId } })], [1, 1]);
}

async function checkOpenLists(page, desk) {
  await page.goto(desk);
  const attention = page.getByTestId("top-attention");
  const quick = page.getByRole("button", { name: "إنشاء سريع" }).first();
  for (const button of [attention, quick]) {
    const open = page.locator('[role="menu"]');
    await button.click();
    await open.waitFor();
    if (button === quick)
      assert.match(await open.getByRole("menuitem").first().innerText(), /طلب/, "order first");
    await page.mouse.click(700, 800);
    await open.waitFor({ state: "detached", timeout: 3_000 });
    await button.click();
    await open.waitFor();
    await page.keyboard.press("Escape");
    await open.waitFor({ state: "detached", timeout: 3_000 });
  }
}

/** A thread with a word from each side: what can be pressed on them, as large as a finger. */
async function checkMessageActions(page, desk, storeId, customer, merchantId) {
  const conversation = await prisma.conversation.create({
    data: {
      kind: "store_customer",
      storeId,
      customerId: customer.id,
      participants: {
        create: [
          { partyKind: "store", partyId: storeId },
          { partyKind: "customer", partyId: customer.id },
        ],
      },
    },
  });
  for (const [authorKind, authorId, body] of [
    ["customer", customer.id, "هل يصل اليوم؟"],
    ["merchant", merchantId, "نعم، مساءً"],
  ])
    await prisma.conversationMessage.create({
      data: { conversationId: conversation.id, authorKind, authorId, body },
    });
  await page.goto(`${desk}/orders/messages?c=${conversation.id}`);
  await page.getByTestId("message-thread").waitFor();
  const small = [];
  const measure = async (locator, name) => {
    const box = await locator.first().boundingBox();
    if (box.height < 44) small.push(`${name}: ${box.height}`);
  };
  await measure(page.getByTestId("message-delete"), "delete");
  await measure(page.getByTestId("message-report"), "report");
  await page.getByTestId("message-report").first().click();
  await measure(page.getByRole("button", { name: "تراجع" }), "back");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/message-actions.png` });
  assert.deepEqual(small, []);
}

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const merchant = await merchantWithListedStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+96477${digits}5`.slice(0, 14),
    password: PASSWORD,
  });
  const { slug, id: storeId, merchantId } = merchant.store;
  const { rows } = await stockedShelf(prisma, storeId);
  const customer = await prisma.customer.create({
    data: { storeId, fullName: "سارة كريم", phone: PHONE, phoneNormalized: PHONE, isGuest: true },
  });
  const order = await completedOrder(prisma, storeId, customer.id, [rows[0]], `${runId}-1`);
  await prisma.returnRequest.create({
    data: {
      storeId,
      orderId: order.id,
      customerId: customer.id,
      reason: "المقاس لا يناسب",
      reversalDeadline: new Date(Date.now() + 10 * DAY),
    },
  });

  browser = (await phoneBrowser()).browser;
  const errors = [];
  const open = async (viewport) => {
    const page = await (await browser.newContext({ viewport })).newPage();
    page.on("pageerror", (error) => errors.push(String(error)));
    page.setDefaultTimeout(10_000);
    await signInMerchantOnPage(page, base, merchant.email, PASSWORD);
    return page;
  };
  const phone = await open({ width: 360, height: 740 });
  const wide = await open({ width: 1280, height: 900 });
  const desk = `${base}/merchant/stores/${slug}/dashboard`;
  const failures = [];
  for (const [name, run] of [
    ["first seen", () => checkFirstSeen(phone, desk)],
    ["return", () => checkReturn(phone, desk)],
    ["market search", () => checkMarketSearch(phone, desk)],
    ["zero price", () => checkZeroPrice(phone, desk, rows[rows.length - 1])],
    ["two presses", () => checkTwoPresses(phone, desk, storeId)],
    ["message actions", () => checkMessageActions(phone, desk, storeId, customer, merchantId)],
    ["open lists", () => checkOpenLists(wide, desk)],
    ["unread", () => checkUnread(phone, desk)],
  ])
    await run().catch((error) =>
      failures.push(`${name}: ${String(error.message).split("\n").slice(0, 9).join(" ")}`)
    );
  assert.deepEqual([failures, errors], [[], []]);
  console.log(JSON.stringify({ suite: "merchant-rounds-browser", passed: true }));
} finally {
  await browser?.close();
  killTree(web);
  await prisma.$disconnect();
}
