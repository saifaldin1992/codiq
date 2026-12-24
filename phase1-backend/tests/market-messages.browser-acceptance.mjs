/**
 * Messaging slice ر-أ in a real browser — the shopper on a phone, the store on a desktop.
 *
 *   phone: «راسل المتجر» on the store page opens the conversation; the assistant greets with
 *   buttons; «طلباتي» answers with this store's order; «أريد موظف» hands it to the store.
 *   desktop: the merchant finds it under «رسائل الزبائن» (تنتظر ردّك) and answers.
 *   phone: the answer arrives by itself (the page asks every fifteen seconds); the envelope in
 *   the header counted it; he deletes a message of his, and blocks — the composer closes.
 */
import assert from "node:assert/strict";
import { chromium, devices } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";
import { seedListedStore } from "./helpers/market-store.mjs";
import { addHomeAddress, signInThroughUi } from "./helpers/market-shopper.mjs";

const runId = `msgui${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const phone = `078${digits}1`.slice(0, 11);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");
const { web, base } = startWebServer({ port: 3299, dbUrl });

let browser;
const storeIds = [];
const summary = {};
try {
  await waitUntilUp(`${base}/api/health`);
  await prisma.storefrontRateLimit.deleteMany({ where: { scope: { startsWith: "message" } } });
  const merchantEmail = `${runId}@codiq.test`;
  const merchantPassword = "MarketMessagesUi!2026";
  const registered = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر",
    phone: `+96477${digits}2`.slice(0, 14),
    email: merchantEmail,
    password: merchantPassword,
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const { store, product } = await seedListedStore(prisma, {
    merchantId: registered.payload.account.id,
    testId: runId,
    label: "a",
  });
  storeIds.push(store.id);

  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );
  const phoneContext = await browser.newContext({ ...devices["iPhone 13"] });
  const page = await phoneContext.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto(`${base}/market/account`);
  await signInThroughUi(page, prisma, phone);
  await page.getByTestId("market-account-name").waitFor();
  // One order, placed over the shopper's own session, so «طلباتي» has something to show.
  const send = async (path, { method = "GET", body, headers = {} } = {}) => {
    const response = await phoneContext.request.fetch(`${base}/api${path}`, {
      method,
      headers: { origin: base, "content-type": "application/json", ...headers },
      data: body,
    });
    return { status: response.status(), payload: await response.json().catch(() => null) };
  };
  const home = await addHomeAddress(send, prisma, `+964${phone.slice(1)}`);
  await send("/market/cart/items", {
    method: "POST",
    body: { productId: product.id, quantity: 1 },
  });
  const placed = await send(`/market/checkout/${store.slug}`, {
    method: "POST",
    body: { addressId: home.id },
    headers: { "idempotency-key": `${runId}-order-1-idempotency` },
  });
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));

  // ── phone: the store page, the assistant ────────────────────────────────────
  await page.goto(`${base}/market/s/${store.slug}`);
  await page.getByTestId("market-message-store").click();
  await page.getByTestId("market-conversation").waitFor();
  await page.getByTestId("message-quick-replies").first().waitFor();
  await page.getByTestId("message-action-orders").first().click();
  await page.getByTestId("message-card-order").first().waitFor();
  assert.ok(
    (await page.getByTestId("message-card-order").first().innerText()).includes(
      placed.payload.order.orderNumber
    ),
    "the card is this store's order"
  );
  await page.getByTestId("message-input").fill("أريد أكلّم موظف");
  await page.getByTestId("message-send").click();
  await page.waitForFunction(
    () => document.querySelector('[data-testid="message-status"]')?.textContent === "بانتظار المتجر"
  );
  summary.assistant = true;

  // ── desktop: the merchant answers ───────────────────────────────────────────
  const desk = await (
    await browser.newContext({ viewport: { width: 1280, height: 900 } })
  ).newPage();
  desk.on("pageerror", (error) => errors.push(`merchant: ${error}`));
  await desk.goto(`${base}/merchant/login`);
  await desk.getByLabel("البريد الإلكتروني أو رقم الهاتف").fill(merchantEmail);
  await desk.getByLabel("كلمة المرور", { exact: true }).fill(merchantPassword);
  await desk.getByRole("button", { name: "تسجيل الدخول" }).click();
  await desk.waitForURL((url) => url.pathname.startsWith(`/merchant/stores/${store.slug}`));
  await desk.goto(`${base}/merchant/stores/${store.slug}/dashboard/orders/messages`);
  await desk.getByTestId("store-conversation-unread").waitFor();
  await desk.getByTestId("store-conversation").click();
  await desk.getByTestId("store-messages-thread").waitFor();
  await desk.getByText("أريد أكلّم موظف").waitFor();
  await desk.getByTestId("message-input").fill("أهلاً، طلبك قيد التجهيز وسيصلك اليوم.");
  await desk.getByTestId("message-send").click();
  await desk.getByTestId("message-staff").or(desk.getByTestId("message-merchant")).waitFor();
  summary.storeAnswered = true;

  // ── phone: it arrives by itself ─────────────────────────────────────────────
  await page.getByText("أهلاً، طلبك قيد التجهيز وسيصلك اليوم.").waitFor({ timeout: 25_000 });
  assert.equal(await page.getByTestId("message-status").innerText(), "بانتظار الزبون");
  summary.polled = true;

  // ── desktop: a saved reply, kept once and used in the conversation ─────────
  await desk.getByRole("button", { name: "كلّ الرسائل" }).click();
  await desk.getByTestId("saved-replies").locator("summary").click();
  await desk.getByTestId("saved-reply-title").fill("وقت التوصيل");
  await desk.getByTestId("saved-reply-body").fill("يصل طلبك خلال يومين داخل بغداد.");
  await desk.getByTestId("saved-reply-add").click();
  await desk.getByText("الردود الجاهزة (١)").waitFor();
  // ق-477: he is on another page when the customer writes again — a line there says so.
  const elsewhere = await desk.context().newPage();
  await elsewhere.goto(`${base}/merchant/stores/${store.slug}/dashboard/products`);
  await elsewhere.getByTestId("top-attention").waitFor();
  const line = elsewhere.getByTestId("message-arrived");
  assert.equal(await line.count(), 0);
  await page.getByTestId("message-input").fill("متى يصل بالضبط؟");
  await page.getByTestId("message-send").click();
  await page.getByText("متى يصل بالضبط؟").waitFor();
  await page.waitForFunction(
    () => document.querySelector('[data-testid="message-status"]')?.textContent === "بانتظار المتجر"
  );
  await elsewhere.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await line.waitFor();
  if (process.env.SHOTS)
    await elsewhere.screenshot({ path: `${process.env.SHOTS}/message-arrived.png` });
  await line.getByRole("button", { name: "وصلتك رسالة من زبون" }).click();
  await elsewhere.getByTestId("store-conversation-unread").waitFor();
  assert.equal(await line.count(), 0);
  await elsewhere.close();
  summary.toldElsewhere = true;
  await desk.getByRole("button", { name: "الكلّ" }).click();
  await desk.getByTestId("store-conversation").first().click();
  await desk.getByTestId("message-saved-reply").selectOption({ label: "وقت التوصيل" });
  assert.equal(
    await desk.getByTestId("message-input").inputValue(),
    "يصل طلبك خلال يومين داخل بغداد."
  );
  await desk.getByTestId("message-send").click();
  await page.getByText("يصل طلبك خلال يومين داخل بغداد.").waitFor({ timeout: 25_000 });
  summary.savedReply = true;

  // ── desktop closes; the phone is asked how it went, and answers ────────────
  await desk.getByTestId("message-close").click();
  await desk.getByTestId("message-closed-note").waitFor();
  await page.getByTestId("message-rating-form").waitFor({ timeout: 25_000 });
  await page.getByRole("button", { name: "نعم" }).click();
  await page.getByTestId("message-rating-star-5").click();
  await page.getByTestId("message-rating-submit").click();
  await page.getByText("قُيّمت بـ ٥ من ٥ — حُلّت.", { exact: false }).waitFor();
  await desk.getByRole("button", { name: "كلّ الرسائل" }).click();
  await desk.getByTestId("store-service-figures").getByText("رضا الزبائن ٥ من ٥").waitFor();
  // Writing again opens a new round with the assistant.
  await page.getByTestId("message-input").fill("سؤال آخر");
  await page.getByTestId("message-send").click();
  await page.getByTestId("message-status").getByText("مع المساعد").waitFor();
  summary.closedAndRated = true;

  // ── phone: delete one of his own, then block ────────────────────────────────
  await page.getByTestId("message-delete").last().click();
  await page.getByTestId("confirm-accept").click();
  await page.getByText("حُذفت هذه الرسالة").first().waitFor();
  await page.getByTestId("message-block-toggle").click();
  await page.waitForFunction(() =>
    document.querySelector('[data-testid="message-input"]')?.hasAttribute("disabled")
  );
  await desk.reload();
  await desk
    .getByTestId("store-conversation")
    .or(desk.getByTestId("store-messages"))
    .first()
    .waitFor();
  summary.blocked = true;

  // ── the inbox list ──────────────────────────────────────────────────────────
  await page.goto(`${base}/market/messages`);
  await page.getByTestId(`market-conversation-${store.slug}`).waitFor();

  // ── the storefront's own customer, on his phone ────────────────────────────
  const front = await browser.newContext({ ...devices["iPhone 13"] });
  const frontPage = await front.newPage();
  frontPage.on("pageerror", (error) => errors.push(`storefront: ${error}`));
  const signUp = await front.request.fetch(`${base}/api/store/${store.slug}/account/register`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    data: {
      phone: `+9647${String(Date.now()).slice(-9)}`,
      email: `front.${Date.now().toString(36)}@codiq.test`,
      password: "FrontCustomerPass2026!",
      fullName: "زبون الواجهة",
    },
  });
  assert.equal(signUp.status(), 201, await signUp.text());
  await frontPage.goto(`${base}/store/${store.slug}/account/messages`);
  await frontPage.getByTestId("storefront-messages").waitFor();
  await frontPage.getByRole("button", { name: "ابدأ المحادثة" }).click(); // ق-484
  await frontPage.getByTestId("message-action-human").click();
  await frontPage.getByText("حوّلتك إلى المتجر").waitFor();
  await desk.reload();
  await desk.getByText("(واجهة المتجر)").waitFor();
  summary.storefrontCustomer = true;
  assert.deepEqual(errors, [], "no script errors on either side");
  console.log(JSON.stringify({ suite: "market-messages-browser", ok: true, summary }, null, 2));
} finally {
  await browser?.close();
  await prisma.store
    .updateMany({ where: { id: { in: storeIds } }, data: { marketStatus: "unlisted" } })
    .catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
}
