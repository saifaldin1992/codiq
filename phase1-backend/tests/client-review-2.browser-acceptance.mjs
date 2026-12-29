/**
 * Platform review 3, the whole client (2026-12-05) — what the review of every screen found, each
 * seen in a real browser. The logic under some of them is in `client-numbers.unit.mjs`.
 *
 *   1. Delivery rates: a fee emptied to retype it, then left, saved free delivery.
 *   2. Plans: an emptied price was published as a free plan version.
 *   3. Store product page: during a deal a one-variant product showed the price before it.
 *   4. Store product page: product A's late answer painted product B's page, and A's quantity
 *      carried over to B.
 *   5. Store cart: a cart that failed to load spun for ever (and checkout called it empty).
 *   6. Store cart: two quick taps on + sent the same quantity twice.
 *   7. Store checkout: IDEMPOTENCY_KEY_REUSED was answered with the same key for ever.
 *   8. Store sign-in: one failed account read right after signing in showed him signed out.
 *   9. Market: a keyboard user could not leave a sheet (no focus inside, no Escape).
 *  10. Merchant orders: a slow answer for the previous search replaced the list for this one.
 *  11. Merchant order: any re-render of the dashboard reloaded the open order and dropped the
 *      internal note being typed.
 *  12. Store order: a refused return request showed the server's raw text, not the Arabic one.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";
import { merchantWithStore, registerOwner, signInPage } from "./helpers/browser-session.mjs";

const port = 3297;
const base = `http://127.0.0.1:${port}`;
const runId = `crw${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");

const { web } = startWebServer({ port, dbUrl, env: { CODIQ_ALLOW_OWNER_REGISTRATION: "true" } });
const storeIds = [];
let browser;
const iqd = (value) => new Intl.NumberFormat("ar-IQ-u-nu-latn").format(value);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const goInApp = (page, path) =>
  page.evaluate((to) => {
    history.pushState(null, "", to);
    dispatchEvent(new PopStateEvent("popstate"));
  }, path);

async function newPage() {
  return (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
}
const signIn = (path, email, password, landing) =>
  signInPage(browser, base, { path, email, password, landing });

try {
  await waitUntilUp(`${base}/api/health`);
  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );

  // ── the merchant, his store and two products ─────────────────────────────
  const { email, password, store } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+96478${digits}4`.slice(0, 14),
  });
  storeIds.push(store.id);
  await prisma.deliveryRate.upsert({
    where: { storeId_governorate: { storeId: store.id, governorate: "Baghdad" } },
    update: { amountIqd: 2500, isEnabled: true },
    create: { storeId: store.id, governorate: "Baghdad", amountIqd: 2500, isEnabled: true },
  });
  const product = (name, sku) =>
    prisma.product.create({
      data: { storeId: store.id, sku, name, priceIqd: 10000, stockQuantity: 50 },
    });
  const productA = await product(`عطر أ ${runId}`, `${runId}-A`);
  const productB = await product(`عطر ب ${runId}`, `${runId}-B`);

  // ── 1. delivery rates ────────────────────────────────────────────────────
  const merchant = await signIn("/merchant/login", email, password, /\/merchant\/stores\//);
  let ratePuts = 0;
  await merchant.route("**/delivery-rates/**", (route) => {
    if (route.request().method() === "PUT") ratePuts += 1;
    return route.fallback();
  });
  await merchant.goto(`${base}/merchant/stores/${runId}/dashboard/settings/shipping`);
  const fee = merchant.getByTestId("delivery-amount-Baghdad");
  await fee.waitFor({ timeout: 15000 });
  await fee.fill("");
  await merchant.getByTestId("delivery-enabled-count").click();
  await pause(800);
  assert.equal(ratePuts, 0, "an emptied fee is not sent as free delivery");
  assert.equal(await fee.inputValue(), "2500", "the field shows the fee it still has");
  const kept = await prisma.deliveryRate.findUnique({
    where: { storeId_governorate: { storeId: store.id, governorate: "Baghdad" } },
  });
  assert.equal(kept.amountIqd, 2500);
  // ج-7: the window beside the fee — moving from «من» to «إلى» sends nothing; leaving the pair
  // sends one change.
  ratePuts = 0;
  await merchant.getByTestId("delivery-days-min-Baghdad").fill("1");
  await merchant.getByTestId("delivery-days-max-Baghdad").click();
  await pause(500);
  assert.equal(ratePuts, 0, "half a window is not sent");
  await merchant.getByTestId("delivery-days-max-Baghdad").fill("3");
  await merchant.getByTestId("delivery-enabled-count").click();
  await merchant.getByTestId("delivery-notice").getByText("مدّة التوصيل").waitFor();
  assert.equal(ratePuts, 1);
  const windowed = await prisma.deliveryRate.findUnique({
    where: { storeId_governorate: { storeId: store.id, governorate: "Baghdad" } },
  });
  assert.deepEqual([windowed.minDays, windowed.maxDays], [1, 3]);
  await merchant.getByTestId("delivery-rate-Baghdad").scrollIntoViewIfNeeded();
  await merchant.getByTestId("delivery-rate-Baghdad").screenshot({
    path: `${process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/tmp"}/delivery-days-merchant.png`,
  });

  // ── 2. plans ─────────────────────────────────────────────────────────────
  const ownerEmail = `${runId}.owner@codiq.test`;
  const ownerPassword = "OwnerReview123!Strong";
  await registerOwner(base, ownerEmail, ownerPassword);
  const owner = await signIn("/platform/login", ownerEmail, ownerPassword, /dashboard/);
  let planPatches = 0;
  await owner.route("**/api/platform/plans/**", (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    planPatches += 1;
    return route.fulfill({ json: { plan: {} } }); // never touch the shared plans
  });
  await owner.goto(`${base}/platform/dashboard/plans`);
  const price = owner.locator('[data-testid^="plan-price-"]').first();
  await price.waitFor({ timeout: 15000 });
  const code = (await price.getAttribute("data-testid")).replace("plan-price-", "");
  await price.fill("");
  owner.on("dialog", (dialog) => void dialog.accept());
  await owner.getByTestId(`plan-save-${code}`).click();
  await owner.getByText(/«السعر الشهري» يجب أن يكون رقماً صحيحاً/).waitFor({ timeout: 5000 });
  assert.equal(planPatches, 0, "an emptied price is refused on screen, not published as 0");

  // ── 3–4. the store's product page ────────────────────────────────────────
  const shopper = await newPage();
  const crashes = [];
  shopper.on("pageerror", (error) => crashes.push(String(error)));
  let holdA = false;
  let releaseA = () => undefined;
  await shopper.route(`**/api/store/${runId}/products/*`, async (route) => {
    if (holdA && route.request().url().endsWith(productA.id)) {
      holdA = false;
      await new Promise((resolve) => (releaseA = resolve));
    }
    const response = await route.fetch();
    const body = await response.json();
    if (body.product?.id === productA.id) {
      // An hourly deal, as the server sends it: the live price on the variant.
      body.product.variants = [
        {
          id: "00000000-0000-4000-8000-00000000d0a1",
          name: "افتراضي",
          sku: `${runId}-A`,
          priceIqd: 7000,
          options: {},
          position: 0,
          isDefault: true,
          isAvailable: true,
        },
      ];
    }
    return route.fulfill({ response, json: body });
  });
  await shopper.goto(`${base}/store/${runId}/products/${productA.id}`);
  const shownPrice = shopper.getByTestId("product-price");
  await shownPrice.waitFor({ timeout: 15000 });
  assert.ok((await shownPrice.innerText()).includes(iqd(7000)), "the deal's price, not 10,000");

  await shopper.getByRole("button", { name: "زيادة الكمية" }).click();
  await shopper.getByRole("button", { name: "زيادة الكمية" }).click();
  await goInApp(shopper, `/store/${runId}/products/${productB.id}`);
  await shopper.locator("h1", { hasText: productB.name }).waitFor();
  assert.equal(
    (
      await shopper
        .getByRole("button", { name: "زيادة الكمية" })
        .locator("xpath=preceding-sibling::span[1]")
        .innerText()
    ).trim(),
    "1",
    "product B starts at one, not at A's three"
  );
  holdA = true; // A's answer is held, B is asked for, then A answers last
  await goInApp(shopper, `/store/${runId}/products/${productA.id}`);
  await pause(300);
  await goInApp(shopper, `/store/${runId}/products/${productB.id}`);
  await shopper.locator("h1", { hasText: productB.name }).waitFor();
  releaseA();
  await pause(800);
  assert.equal(
    await shopper.locator("h1", { hasText: productA.name }).count(),
    0,
    "A's late answer does not paint B's page"
  );

  // ── 5. a cart that failed to load ────────────────────────────────────────
  const phone = `+96479${digits}5`.slice(0, 14);
  const shopperPassword = "ShopperReview!2026";
  const account = await shopper.request.post(`${base}/api/store/${runId}/account/register`, {
    headers: { origin: base },
    data: { phone, password: shopperPassword, fullName: "زبون", email: `${runId}.s@codiq.test` },
  });
  assert.equal(account.status(), 201, await account.text());
  const added = await shopper.request.post(`${base}/api/store/${runId}/cart/items`, {
    headers: { origin: base },
    data: { productId: productB.id, quantity: 1 },
  });
  assert.equal(added.status(), 200, await added.text());
  const cartDown = (route) =>
    route.request().method() === "GET" && route.request().url().endsWith("/cart")
      ? route.fulfill({ status: 503, json: { error: { code: "X", message: "down" } } })
      : route.fallback();
  await shopper.route(`**/api/store/${runId}/cart`, cartDown);
  await shopper.goto(`${base}/store/${runId}/cart`);
  await shopper.getByRole("button", { name: /إعادة|حاول/ }).waitFor({ timeout: 10000 });
  await shopper.goto(`${base}/store/${runId}/checkout`);
  await shopper.getByText("تعذّر تحميل السلة.").waitFor({ timeout: 10000 });
  assert.equal(await shopper.getByText("سلتك فارغة").count(), 0, "a failed cart is not empty");
  await shopper.unroute(`**/api/store/${runId}/cart`, cartDown);

  // ── 6. two quick taps on + ───────────────────────────────────────────────
  let quantityPuts = 0;
  await shopper.route(`**/api/store/${runId}/cart/items/*`, async (route) => {
    if (route.request().method() === "GET") return route.fallback();
    quantityPuts += 1;
    await pause(600);
    return route.fallback();
  });
  await shopper.goto(`${base}/store/${runId}/cart`);
  const plus = shopper.getByRole("button", { name: "زيادة الكمية" }).first();
  await plus.waitFor({ timeout: 10000 });
  await plus.click();
  await plus.click({ force: true, timeout: 1000 }).catch(() => undefined);
  await pause(1500);
  assert.equal(quantityPuts, 1, "the second tap waits for the first answer");
  await shopper.unroute(`**/api/store/${runId}/cart/items/*`);

  // ── 7. IDEMPOTENCY_KEY_REUSED ────────────────────────────────────────────
  const addressMade = await shopper.request.post(`${base}/api/store/${runId}/account/addresses`, {
    headers: { origin: base },
    data: {
      recipientName: "زبون",
      landmark: "شارع الاختبار 3",
      city: "Baghdad",
      governorate: "Baghdad",
      phoneContact: phone,
      isDefault: true,
    },
  });
  assert.equal(addressMade.status(), 201, await addressMade.text());
  const keys = [];
  await shopper.route(`**/api/store/${runId}/checkout`, (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    keys.push(route.request().headers()["idempotency-key"]);
    return route.fulfill({
      status: 409,
      json: { error: { code: "IDEMPOTENCY_KEY_REUSED", message: "reused" } },
    });
  });
  await shopper.goto(`${base}/store/${runId}/checkout`);
  const submit = shopper.getByTestId("checkout-submit");
  await submit.waitFor({ timeout: 15000 });
  // ج-7: the merchant's window for his address, under the fee.
  await shopper.getByTestId("delivery-window").getByText("يصلك خلال 1–3 أيّام").waitFor();
  await shopper.waitForFunction(
    () => !document.querySelector('[data-testid="checkout-submit"]')?.disabled,
    null,
    { timeout: 15000 }
  );
  const tap = async () => {
    await submit.click();
    await shopper.getByTestId("order-review-confirm").click(); // ق-505
    await pause(1200);
  };
  await tap();
  await tap();
  assert.equal(keys.length, 2, "both taps reached the server");
  assert.notEqual(keys[0], keys[1], "the second tap goes under a new key");
  await shopper.unroute(`**/api/store/${runId}/checkout`);

  // ── 8. one failed account read right after signing in ────────────────────
  const fresh = await newPage();
  let signedIn = false;
  let accountReads = 0;
  await fresh.route(`**/api/store/${runId}/account/login`, (route) => {
    signedIn = true;
    return route.fallback();
  });
  await fresh.route(`**/api/store/${runId}/account`, (route) => {
    if (route.request().method() !== "GET" || !signedIn) return route.fallback();
    accountReads += 1; // the one read right after signing in fails; the rest go through
    return accountReads === 1
      ? route.fulfill({ status: 503, json: { error: { code: "X", message: "down" } } })
      : route.fallback();
  });
  await fresh.goto(`${base}/store/${runId}/account/login?returnTo=/store/${runId}/checkout`);
  await fresh.getByTestId("sign-in-phone").fill(phone);
  await fresh.getByTestId("sign-in-password").fill(shopperPassword);
  await fresh.keyboard.press("Enter");
  await fresh.waitForURL((url) => url.pathname.endsWith("/checkout"), { timeout: 15000 });
  assert.ok(accountReads > 0, "the account was read after signing in");
  // Signed in, his saved address is offered; signed out (or as a guest) it is not.
  await fresh.getByText("شارع الاختبار 3").first().waitFor({ timeout: 10000 });

  // ── 9. a market sheet, by keyboard ───────────────────────────────────────
  const market = await newPage();
  await market.goto(`${base}/market/stores`);
  const opener = market.getByRole("button", { name: /كيف نرتّب/ }).first();
  await opener.waitFor({ timeout: 15000 });
  await opener.focus();
  await market.keyboard.press("Enter");
  const sheet = market.getByTestId("market-ranking-sheet");
  await sheet.waitFor();
  assert.ok(
    await sheet.evaluate((node) => node.contains(document.activeElement)),
    "focus moves into the sheet"
  );
  await market.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached", timeout: 3000 });
  assert.ok(
    await opener.evaluate((node) => node === document.activeElement),
    "focus comes back to what opened it"
  );

  // ── 10–11. the merchant's orders ────────────────────────────────────────
  const { address } = await addressMade.json();
  const placeOrder = async (productId, n) => {
    const cartNow = await shopper.request.post(`${base}/api/store/${runId}/cart/items`, {
      headers: { origin: base },
      data: { productId, quantity: 1 },
    });
    const placed = await shopper.request.post(`${base}/api/store/${runId}/checkout`, {
      headers: { origin: base, "idempotency-key": `${runId}-order-${n}` },
      data: {
        cartVersion: (await cartNow.json()).cart.version,
        addressId: address.id,
        paymentMethodCode: "cod",
      },
    });
    assert.equal(placed.status(), 201, await placed.text());
    return (await placed.json()).order;
  };
  const first = await placeOrder(productA.id, 1);
  const second = await placeOrder(productB.id, 2);

  let holdSearch = null;
  await merchant.route(`**/api/merchant/stores/${runId}/orders?**`, async (route) => {
    const q = new URL(route.request().url()).searchParams.get("q");
    if (q === first.orderNumber) await new Promise((resolve) => (holdSearch = resolve));
    return route.fallback();
  });
  await merchant.goto(`${base}/merchant/stores/${runId}/dashboard/orders`);
  const search = merchant.getByLabel("البحث برقم الطلب");
  await search.waitFor({ timeout: 15000 });
  await merchant.getByText(second.orderNumber).first().waitFor({ timeout: 15000 });
  await search.fill(first.orderNumber);
  await search.press("Enter");
  await pause(400);
  await search.fill(second.orderNumber);
  await search.press("Enter");
  await pause(1200);
  holdSearch?.();
  await pause(1200);
  assert.equal(
    await merchant.getByText(first.orderNumber).count(),
    0,
    "the previous search's late answer does not replace this one's list"
  );

  // 21-هـ: the print sheet is a modal — focus goes into it, Escape closes it and gives focus
  // back to the button that opened it.
  await merchant.getByTestId(`order-select-${second.orderNumber}`).check();
  const printButton = merchant.getByTestId("orders-print-picking");
  await printButton.click();
  const printSheet = merchant.getByRole("dialog", { name: "قائمة تجهيز" });
  await printSheet.waitFor();
  assert.ok(
    await printSheet.evaluate((box) => box.contains(document.activeElement)),
    "opening the print sheet moves focus into it"
  );
  await merchant.keyboard.press("Escape");
  await printSheet.waitFor({ state: "detached" });
  assert.ok(
    await printButton.evaluate((button) => document.activeElement === button),
    "Escape closes the print sheet, focus back on «قائمة تجهيز»"
  );

  await merchant.setViewportSize({ width: 390, height: 844 });
  let orderReads = 0;
  await merchant.route(`**/api/merchant/stores/${runId}/orders/${second.id}`, (route) => {
    if (route.request().method() === "GET") orderReads += 1;
    return route.fallback();
  });
  // ج-12: the first parcel was turned back at the door — the shopper's next order says so.
  await prisma.orderStatusEvent.create({
    data: {
      storeId: store.id,
      orderId: first.id,
      fromStatus: "out_for_delivery",
      toStatus: "returned",
      actorKind: "system",
    },
  });
  await merchant.goto(`${base}/merchant/stores/${runId}/dashboard/orders/${second.id}`);
  const note = merchant.getByLabel("ملاحظة داخلية جديدة");
  await note.waitFor({ timeout: 15000 });
  const record = merchant.getByTestId("delivery-record");
  assert.equal(await record.innerText(), "رفض الاستلام 1 من 1");
  assert.equal(await record.getAttribute("data-tone"), "danger");
  await merchant.screenshot({
    path: `${process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/tmp"}/delivery-record-order.png`,
  });
  await note.fill(`ملاحظة قيد الكتابة ${runId}`);
  const readsBefore = orderReads;
  await merchant.getByRole("button", { name: "فتح القائمة" }).first().click();
  await pause(1000);
  assert.equal(orderReads, readsBefore, "opening the menu does not reload the order");
  await merchant.keyboard.press("Escape");
  assert.equal(await note.inputValue(), `ملاحظة قيد الكتابة ${runId}`, "the note is still there");

  // ── 12. a refused return request reads in Arabic ─────────────────────────
  await prisma.storeOrder.update({ where: { id: first.id }, data: { status: "completed" } });
  await shopper.route(`**/api/store/${runId}/account/orders/${first.id}/returns`, (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 429,
          json: { error: { code: "RATE_LIMITED", message: "Too many requests" } },
        })
      : route.fallback()
  );
  await shopper.goto(`${base}/store/${runId}/account/orders/${first.id}`);
  await shopper.getByTestId("request-return-open").click({ timeout: 15000 });
  await shopper.getByTestId("return-kind-exchange").waitFor(); // ق-315: he chooses the kind
  await shopper.getByTestId("return-reason").fill("المقاس غير مناسب");
  await shopper.getByTestId("request-return-confirm").click();
  const refusal = shopper.getByTestId("request-return-error");
  await refusal.waitFor({ timeout: 10000 });
  assert.match(await refusal.innerText(), /كثرت المحاولات/, "12: the Arabic text, not the raw one");

  assert.deepEqual(crashes, [], "no screen crashed");
  console.log(JSON.stringify({ suite: "client-review-2", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  for (const id of storeIds) await prisma.store.delete({ where: { id } }).catch(() => undefined);
  await prisma.$disconnect();
}
