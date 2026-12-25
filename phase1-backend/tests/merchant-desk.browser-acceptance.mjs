/**
 * ق-493, ق-494, ق-495 — a merchant's day at his dashboard, and his employee's, on a phone of 360:
 *   • an employee is shown the buttons of what he may do, and no other;
 *   • the sales report of 90 days writes names under its bars that do not touch, and «تحديث» asks
 *     the server again;
 *   • after an act on one product the merchant is still where he was in the list;
 *   • a panel whose reading failed says so and reads again on a press;
 *   • «تعديل» on a coupon brings its form to the eye, with the coupon in it;
 *   • a bundle's products are named in full;
 *   • nothing on the share image stands on anything else;
 *   • the example order stays until it is closed;
 *   • two presses save once;
 *   • a day taken out of «من» or «إلى» leaves the screen where it is, asking for the day;
 *   • an order written by hand has no governorate and no fee until he chooses one;
 *   • the ready products file comes back in as it went out, and a mistake is named by its row.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Prisma } from "@prisma/client";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";
import {
  merchantWithStore,
  phoneBrowser,
  signInMerchantOnPage,
} from "./helpers/browser-session.mjs";
import { jsonRequest } from "./helpers/json-request.mjs";
import { hireOrderStaff } from "./helpers/order-staff.mjs";

const port = 3329;
const base = `http://127.0.0.1:${port}`;
const runId = `desk${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web } = startWebServer({ port, dbUrl });
const DAY = 86_400_000;
const PRODUCTS = 110;
const LONG = "طقم أواني طبخ من الغرانيت مع أغطية زجاجية وملاعق خشبية";
let browser;

/** Products past the first page of the list, twelve coupons, a new order and one on every other day of the last ninety. */
async function furnish(storeId) {
  await prisma.product.createMany({
    data: Array.from({ length: PRODUCTS }, (_, at) => ({
      storeId,
      sku: `${runId}-${at}`,
      name: `${LONG} ${at}`,
      priceIqd: 10_000 + at,
      stockQuantity: 9,
    })),
  });
  for (let at = 1; at <= 12; at += 1)
    await prisma.coupon.create({
      data: {
        storeId,
        code: `DESK${at}`,
        codeNormalized: `DESK${at}`,
        kind: "percent",
        percentOff: at,
      },
    });
  for (let at = 0; at < 45; at += 1)
    await prisma.storeOrder.create({
      data: {
        storeId,
        orderNumber: `${runId}-${at}`,
        status: at ? "completed" : "new",
        source: "storefront",
        customerName: "زبون الاختبار",
        subtotalIqd: 5_000,
        totalIqd: 5_000,
        createdAt: new Date(Date.now() - at * 2 * DAY),
      },
    });
}

const boxesOf = (locator) =>
  locator.evaluateAll((all) =>
    all.map((one) => {
      const { left, right, top, bottom } = one.getBoundingClientRect();
      return { left, right, top, bottom };
    })
  );
const touch = (one, other) =>
  one.left < other.right &&
  other.left < one.right &&
  one.top < other.bottom &&
  other.top < one.bottom;
const pairs = (boxes) => boxes.flatMap((one, at) => boxes.slice(at + 1).map((two) => [one, two]));
const inView = (locator) =>
  locator.evaluate((one) => {
    const { top, bottom } = one.getBoundingClientRect();
    return top >= 0 && bottom <= innerHeight;
  });

async function checkReport(page, desk) {
  await page.goto(`${desk}/orders/reports`);
  await page.getByRole("button", { name: "٩٠ يوماً" }).click();
  await page.waitForLoadState("networkidle");
  const names = await boxesOf(page.locator("svg[role=img] text"));
  assert.ok(names.length > 3, "the chart names some of its bars");
  assert.ok(!pairs(names).some(([one, two]) => touch(one, two)), "names stand on each other");
  const [asked] = await Promise.all([
    page.waitForRequest((request) => request.url().includes("/marketing/analytics/summary")),
    page.getByRole("button", { name: "تحديث" }).click(),
  ]);
  assert.ok(Date.now() - new Date(new URL(asked.url()).searchParams.get("to")) < 5_000);
}

/** The list goes past its first page, one product is removed from it, and the rest stay. */
async function checkList(page, desk) {
  await page.goto(`${desk}/products`);
  const cards = page.getByRole("button", { name: "مشاركة" });
  await page.getByTestId("products-more").click();
  await page.waitForFunction(
    (all) => document.querySelectorAll("article").length === all,
    PRODUCTS,
    { timeout: 10_000 }
  );
  await page.getByRole("button", { name: "إزالة" }).last().click();
  await page.getByTestId("delete-sheet-confirm").click();
  await page.getByTestId("trash-undo-bar").waitFor();
  await page.waitForTimeout(1_000);
  assert.equal(await cards.count(), PRODUCTS - 1, "the list went back to its first page");
  const at = await page.evaluate(() => scrollY / document.documentElement.scrollHeight);
  assert.ok(at > 0.8, "the page went back to its top");
}

async function checkUnread(page, desk) {
  const late = "**/settings/late-orders";
  await page.route(late, (route) => route.abort());
  await page.goto(`${desk}/settings/shipping`);
  const unread = page.getByTestId("panel-not-read").first();
  await unread.waitFor();
  await page.unroute(late);
  await page.getByRole("button", { name: "أعد المحاولة" }).first().click();
  await page.getByTestId("late-days-card").waitFor();
}

async function checkCoupon(page, desk) {
  await page.goto(`${desk}/marketing/coupons`);
  await page.getByTestId("coupon-row-DESK1").getByRole("button", { name: "تعديل" }).click();
  await page.waitForTimeout(800);
  const code = page.getByTestId("coupon-code-input");
  assert.equal(await code.inputValue(), "DESK1");
  assert.ok(await inView(code), "the form is out of sight");
  assert.ok(await code.evaluate((input) => input === document.activeElement), "not ready to type");
}

async function checkBundle(page, desk) {
  await page.goto(`${desk}/products/bundles`);
  await page.getByRole("button", { name: "حزمة جديدة" }).click();
  await page.getByTestId("bundle-search").fill(`${LONG} 7`);
  await page.getByTestId("bundle-pick").first().click();
  const name = page.getByTestId("bundle-line").getByText(LONG).first();
  await name.waitFor();
  const cut = await name.evaluate((line) => line.scrollWidth > line.clientWidth + 1);
  assert.ok(!cut, "the product's name is cut");
}

/** Every line and the photo's box, as they are painted. */
async function checkShareImage(page, desk) {
  await page.addInitScript(() => {
    const painted = (globalThis.painted = []);
    const own = CanvasRenderingContext2D.prototype;
    const { fillText, clip } = own;
    own.fillText = function (text, x, y, most) {
      const size = this.measureText(text);
      const wide = Math.min(size.width, most ?? size.width);
      const top = y - size.actualBoundingBoxAscent;
      const bottom = y + size.actualBoundingBoxDescent;
      painted.push({ text, left: x - wide, right: x, top, bottom });
      return fillText.call(this, text, x, y, most);
    };
    own.clip = function (...how) {
      painted.photo = true;
      return clip.apply(this, how);
    };
    const { fillRect } = own;
    own.fillRect = function (x, y, width, height) {
      if (painted.photo)
        painted.push({ text: "photo", left: x, right: x + width, top: y, bottom: y + height });
      painted.photo = false;
      return fillRect.call(this, x, y, width, height);
    };
  });
  await page.goto(`${desk}/products`);
  await page.getByRole("button", { name: "مشاركة" }).first().click();
  const card = page.getByTestId("share-card");
  await card.getByRole("button", { name: "تنزيل" }).and(page.locator(":enabled")).waitFor();
  const painted = await page.evaluate(() => [...globalThis.painted]);
  assert.ok(
    painted.some((one) => one.text === "photo"),
    "the photo has its place"
  );
  assert.ok(painted.length >= 5, `few lines: ${painted.map((one) => one.text).join(" | ")}`);
  for (const [one, two] of pairs(painted))
    assert.ok(!touch(one, two), `«${one.text}» stands on «${two.text}»`);
}

/** Every step done but the example: the card goes once it is seen, and the example stays. */
async function checkExample(page, slug, desk) {
  const url = `/api/merchant/stores/${slug}/onboarding`;
  const answer = (await (await page.request.get(`${base}${url}`)).json()).onboarding;
  const steps = answer.steps.map((step) => ({ ...step, done: step.key !== "order_preview" }));
  const left = { ...answer, steps, visible: true };
  let seen = false;
  await page.route(`**${url}**`, (route) => {
    seen ||= route.request().url().endsWith("preview-seen");
    return route.fulfill({ json: { onboarding: { ...left, visible: !seen } } });
  });
  await page.goto(desk);
  await page.getByTestId("onboarding-cta-order_preview").click();
  await page.waitForTimeout(800);
  assert.ok(seen, "the example on the screen was told to the server");
  await page.getByTestId("onboarding-preview").waitFor({ timeout: 2_000 });
  await page.getByTestId("onboarding-preview-close").click();
  await page.getByTestId("onboarding-preview").waitFor({ state: "detached" });
}

async function checkTwoPresses(page, desk, storeId) {
  await page.goto(`${desk}/orders/messages`);
  await page.getByTestId("saved-replies").locator("summary").click();
  await page.getByTestId("saved-reply-title").fill("وقت التوصيل");
  await page.getByTestId("saved-reply-body").fill("خلال يومين");
  await page.route("**/saved-replies", async (route) => {
    await new Promise((done) => setTimeout(done, 400));
    return route.continue();
  });
  const add = page.getByTestId("saved-reply-add");
  await add.evaluate((button) => {
    button.click();
    setTimeout(() => button.click(), 100);
  });
  await page.waitForTimeout(1_500);
  assert.equal(await prisma.storeSavedReply.count({ where: { storeId } }), 1);
}

/** Either end of the days, taken out: nothing is asked of the server until it is back. */
async function checkClearedDay(page, desk) {
  for (const [path, card] of [
    ["", "home-indicators"],
    ["/orders/delivery", "courier-movement"],
  ]) {
    await page.goto(`${desk}${path}`);
    const shown = page.getByTestId(card);
    await shown.waitFor();
    await page.waitForLoadState("networkidle");
    for (const at of [0, 1]) {
      const day = shown.locator("input[type=date]").nth(at);
      const was = await day.inputValue();
      const asked = [];
      const listen = (request) => request.url().includes("/api/") && asked.push(request.url());
      page.on("request", listen);
      await day.fill("");
      await shown.getByText("اختر تاريخ البداية والنهاية").waitFor({ timeout: 3_000 });
      await page.waitForTimeout(400);
      page.off("request", listen);
      const ranged = asked.filter((url) => /from=|dashboard\/home|indicators/.test(url));
      assert.deepEqual(ranged, [], `${card}: asked for no days`);
      await day.fill(was);
      await shown.getByText("اختر تاريخ البداية والنهاية").waitFor({ state: "detached" });
    }
  }
}

/** ق-511: while a smaller plan leaves him some days, the line names what stops, and when. */
async function checkStopping(page, desk, storeId) {
  const day = new Date(Date.now() + 7 * DAY);
  const his = { merchant: { stores: { some: { id: storeId } } }, status: "active" };
  const say = (featuresStopping) =>
    prisma.merchantSubscription.updateMany({ where: his, data: { featuresStopping } });
  await say({ bundles: day, custom_domain: day });
  await page.goto(desk);
  const line = page.getByTestId("features-stopping");
  const words = await line.innerText();
  const said = new Intl.DateTimeFormat("ar-IQ", { dateStyle: "medium", timeZone: "Asia/Baghdad" });
  assert.match(words, /دومين خاصّ والحزم/);
  assert.ok(words.includes(said.format(day)), words);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/stopping.png` });
  await line.getByRole("button").click();
  await page.waitForURL(/settings\/subscription/);
  await say(Prisma.DbNull);
}

async function checkManualOrder(page, desk) {
  await page.goto(`${desk}/orders/manual`);
  const governorate = page.getByTestId("manual-order-governorate");
  await page.waitForLoadState("networkidle");
  assert.equal(await governorate.inputValue(), "", "no governorate is chosen for him");
  await page.getByTestId("manual-order-fullName").fill("زبون الهاتف");
  await page.getByTestId("manual-order-phone").fill("07712345678");
  await page.getByTestId("manual-order-search").fill(`${LONG} 7`);
  await page.getByTestId("manual-order-pick").first().click();
  await page.getByTestId("manual-order-line1").fill("قرب الجسر");
  const sent = [];
  page.on("request", (request) => request.method() === "POST" && sent.push(request.url()));
  await page.getByTestId("manual-order-submit").click();
  await page.waitForTimeout(400);
  assert.deepEqual(sent, [], "nothing is saved without one");
  assert.ok(await governorate.evaluate((field) => !field.checkValidity()), "it names the field");
  await governorate.selectOption("Basra");
  await page.getByTestId("manual-order-fee").fill("5000");
  await page.getByTestId("manual-order-submit").click();
  await page.waitForURL(/\/orders\/[0-9a-f-]{36}$/);
}

async function checkProductsFile(page, desk, storeId) {
  await page.goto(`${desk}/products/import-export`);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("csv-template").click(),
  ]);
  assert.match(download.suggestedFilename(), /\.xlsx$/);
  const ready = await readFile(await download.path());
  const file = page.getByTestId("csv-file-input");
  const check = async (name, buffer) => {
    await file.setInputFiles({ name, mimeType: "application/octet-stream", buffer });
    await page.getByTestId("csv-dryrun").click();
  };
  const before = await prisma.product.count({ where: { storeId } });
  await check(
    "ناقص.csv",
    Buffer.from("رمز المنتج,رمز الخيار,اسم المنتج,السعر\nA1,A1,منتج بلا سعر,\n")
  );
  const mistakes = page.getByTestId("csv-errors-table");
  await mistakes.waitFor();
  assert.match(await mistakes.textContent(), /السطر ٢.*«السعر/, await mistakes.textContent());
  await check("منتجاتي.xlsx", ready);
  await page.getByTestId("csv-dryrun-summary").getByText("لا أخطاء").waitFor();
  await page.getByTestId("csv-commit").click();
  await page.getByTestId("csv-import-success").waitFor();
  assert.ok((await prisma.product.count({ where: { storeId } })) > before, "products came in");
}

/** `store_staff` may look, change the stock and move an order; the rest is not on his screens. */
async function checkEmployee(page, slug, order) {
  const desk = `${base}/staff/stores/${slug}/dashboard`;
  await page.goto(`${desk}/products`);
  await page.getByRole("button", { name: "مشاركة" }).first().waitFor();
  for (const name of ["تعديل", "إزالة", "نسخ", "إضافة منتج"])
    assert.equal(await page.getByRole("button", { name }).count(), 0, `he is shown «${name}»`);
  await page
    .getByRole("button", { name: /^الخيارات/ })
    .first()
    .click();
  const options = page.getByTestId("variant-manager");
  await options.getByRole("button", { name: "ضبط المخزون" }).first().waitFor();
  for (const name of ["تحرير", "إزالة", "إضافة خيار"])
    assert.equal(await options.getByRole("button", { name }).count(), 0, `he is shown «${name}»`);

  await page.goto(`${desk}/orders/${order.id}`);
  await page.getByTestId("order-note-input").waitFor();
  const hired = await prisma.storeStaffMembership.findFirstOrThrow({
    where: { store: { slug } },
  });
  await prisma.staffMembershipPermissionOverride.create({
    data: { membershipId: hired.id, permissionCode: "orders.update", effect: "deny" },
  });
  await page.reload();
  await page.getByTestId("order-internal-panel").waitFor();
  await page.waitForLoadState("networkidle");
  assert.equal(await page.getByTestId("order-note-input").count(), 0, "he may not write there");
  assert.equal(await page.getByRole("button", { name: "إلغاء الطلب" }).count(), 0);
}

try {
  await waitUntilUp(`${base}/api/health`);
  const merchant = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  const { slug, id: storeId } = merchant.store;
  await furnish(storeId);
  const newest = await prisma.storeOrder.findFirstOrThrow({ where: { storeId, status: "new" } });
  browser = (await phoneBrowser()).browser;
  const errors = [];
  const open = async (who) => {
    const viewport = { width: 360, height: 740 };
    const page = await (await browser.newContext({ viewport, isMobile: true })).newPage();
    page.on("pageerror", (error) => errors.push(`${who}: ${error}`));
    page.setDefaultTimeout(10_000);
    return page;
  };
  const failures = [];
  const step = async (name, run) => {
    try {
      await run();
    } catch (error) {
      failures.push(`${name}: ${String(error.message).split("\n").slice(0, 3).join(" ")}`);
    }
  };

  const page = await open("merchant");
  await signInMerchantOnPage(page, base, merchant.email, merchant.password);
  const desk = `${base}/merchant/stores/${slug}/dashboard`;
  await step("cleared day", () => checkClearedDay(page, desk));
  await step("manual order", () => checkManualOrder(page, desk));
  await step("features stopping", () => checkStopping(page, desk, storeId));
  await step("report", () => checkReport(page, desk));
  await step("coupon", () => checkCoupon(page, desk));
  await step("bundle", () => checkBundle(page, desk));
  await step("unread", () => checkUnread(page, desk));
  await step("two presses", () => checkTwoPresses(page, desk, storeId));
  await step("share image", () => checkShareImage(page, desk));
  await step("list", () => checkList(page, desk));
  await step("products file", () => checkProductsFile(page, desk, storeId));
  await step("example", () => checkExample(page, slug, desk));

  await step("employee", async () => {
    const api = `${base}/api`;
    const request = jsonRequest(api);
    const { payload } = await request("/auth/merchant/login", {
      method: "POST",
      body: { identifier: merchant.email, password: merchant.password },
    });
    await hireOrderStaff(request, api, { slug, token: payload.accessToken, testId: runId });
    const his = await open("employee");
    const signedIn = await his.request.post(`${api}/auth/staff/stores/${slug}/login`, {
      headers: { origin: base },
      data: { email: `${runId}.staff@codiq.test`, password: `${runId}-staff-temp-pass` },
    });
    assert.ok(signedIn.ok(), `the employee's sign-in answered ${signedIn.status()}`);
    await checkEmployee(his, slug, newest);
  });

  assert.deepEqual(errors, [], "no script error on either screen");
  assert.deepEqual(failures, [], "every step holds");
  console.log(JSON.stringify({ suite: "merchant-desk-browser", status: "passed" }));
} finally {
  await browser?.close();
  await prisma.$disconnect();
  await killTree(web);
}
