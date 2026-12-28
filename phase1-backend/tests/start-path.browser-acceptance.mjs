/**
 * ق-499, ق-500 — a new merchant's first day, with nothing to follow but his dashboard.
 *
 *   1. The start card is the first thing on his home. A saved draft leaves its step open, is
 *      named on the card, and is published from it.
 *   2. The example order is not counted before it is on the screen; the phone's Back leaves it.
 *   3. Step after step from the card alone, to the example order and the shared link; then the
 *      card is gone, and stays gone.
 *   4. «ساعدني» is on every screen of his dashboard, and explains that screen: over the foot of a
 *      phone, and beside the page on a computer, where it follows him from page to page.
 *   5. Codiq's WhatsApp shows once its number is set, and carries his store and his page.
 *
 * Run: pnpm start-path:browser
 */
import assert from "node:assert/strict";
import sharp from "sharp";
import { merchantOnPhone } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { jsonRequest } from "./helpers/json-request.mjs";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { MERCHANT_SECTIONS } from "./helpers/screen-paths.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `path${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const bucket = await startMotoBucket(4634, `codiq-${runId}`);
const { web, base } = startWebServer({
  port: 3378,
  dbUrl,
  env: { CODIQ_ALLOW_OWNER_REGISTRATION: "true" },
});
const { createStoreFoundation } = await import("../src/services/store-bootstrap.service.ts");
const HOME = `${base}/merchant/stores/${runId}/dashboard`;
const NUMBER = "+9647700000001";
let browser;

const picture = async () => ({
  name: "perfume.png",
  mimeType: "image/png",
  buffer: await sharp({ create: { width: 600, height: 600, channels: 3, background: "#1450ff" } })
    .png()
    .toBuffer(),
});

/** From an empty store to a finished path, by the card's own buttons. */
async function walkTheSteps(page, storeId) {
  const step = (key) => page.getByTestId(`onboarding-step-${key}`);
  const cta = (key) => page.getByTestId(`onboarding-cta-${key}`);
  const done = (key) => step(key).getByText("اكتملت").waitFor({ state: "attached" });
  const seenAt = async () =>
    (await prisma.store.findUniqueOrThrow({ where: { id: storeId } })).onboardingPreviewSeenAt;

  // ── 1. a draft is not a product in the shop ──────────────────────────────
  await page.goto(HOME);
  await cta("first_product").waitFor();
  const top = await page.getByTestId("merchant-onboarding").boundingBox();
  assert.ok(top.y < 200, `the card opens the home, and stands at ${top.y}`);
  assert.ok(await cta("order_preview").isDisabled(), "no product, no example to open");
  await cta("first_product").click();
  await page.waitForURL("**/dashboard/products/add");
  await page.getByLabel("اسم المنتج").fill("عطر الورد");
  await page.getByLabel("السعر بالدينار العراقي").fill("25000");
  await page.getByLabel("كمية المخزون").fill("4");
  await page.getByTestId("product-save-draft").click();
  await page.getByText("حُفظ").first().waitFor();
  await page.goto(HOME);
  await step("first_product").getByText("منتجك «عطر الورد» محفوظ ولم يُنشر بعد").waitFor();
  await step("first_product").getByText("مسودة", { exact: true }).waitFor();
  assert.equal(await prisma.product.count({ where: { storeId, isActive: true } }), 0);
  await page.getByTestId("onboarding-publish").click();
  await done("first_product");
  assert.equal(await prisma.product.count({ where: { storeId, isActive: true } }), 1);

  // ── 2. the example counts once it is seen ────────────────────────────────
  assert.equal(await seenAt(), null);
  await cta("order_preview").click();
  const example = page.getByTestId("onboarding-preview");
  await example.getByText("عطر الورد").waitFor();
  await example.getByText("بغداد").waitFor();
  assert.match(await example.innerText(), /٣٠[,٬]٠٠٠/, "his price and his delivery, added up");
  await page
    .waitForResponse((response) => response.url().endsWith("/preview-seen"))
    .catch(() => {});
  await page.goBack();
  await example.waitFor({ state: "detached" });
  await done("order_preview");
  assert.ok(await seenAt(), "opened, and remembered");
  assert.equal(await prisma.storeOrder.count({ where: { storeId } }), 0, "an example is no order");

  // ── 3. the rest of the card ──────────────────────────────────────────────
  await cta("product_image").click();
  await page.getByTestId("product-edit-P-1001").click();
  await page.getByTestId("product-pictures-input").setInputFiles([await picture()]);
  await page.getByTestId("product-pictures-upload").click();
  await page.getByText("أُضيفت الصور.").waitFor();
  await page.goto(HOME);
  await done("product_image");
  await cta("delivery_enabled").click();
  await page.getByTestId("delivery-accept").click();
  await page.getByTestId("delivery-notice").waitFor();
  await page.goto(HOME);
  await done("delivery_enabled");
  await done("store_published");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: async () => {} });
  });
  await cta("store_shared").click();
  await page.getByTestId("merchant-onboarding").waitFor({ state: "detached" });
  await page.reload();
  await page.getByTestId("top-help").waitFor();
  await page.waitForLoadState("networkidle");
  assert.equal(await page.getByTestId("merchant-onboarding").count(), 0, "done is done");
}

const nameOf = (page) => page.locator("main h1:visible, header h1:visible").first();

/** The panel on every one of these screens, saying that screen's own name. */
async function explained(context, sections) {
  const page = await context.newPage();
  const wrong = [];
  for (const section of sections) {
    await page.goto(`${HOME}/${section}`);
    await page.getByTestId("top-help").click();
    await page.getByTestId("help-steps").locator("li").first().waitFor();
    const title = await page.getByTestId("help-panel").getByRole("heading").first().innerText();
    const name = await nameOf(page).innerText();
    if (title !== `شرح صفحة ${name}`) wrong.push(`${section}: «${title}» on «${name}»`);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) wrong.push(`${section}: ${over}px wider than the window`);
  }
  await page.close();
  return wrong;
}

/** The same button on a phone: a sheet with the screen's questions, and Codiq's number or none. */
async function helpOnPhone(page) {
  await page.goto(`${HOME}/orders`);
  await page.getByTestId("top-help").click();
  const panel = page.getByRole("dialog");
  await panel.getByText("شرح صفحة كلّ الطلبات").waitFor();
  await panel.getByRole("button", { name: "كيف أؤكّد الطلب مع الزبون؟" }).click();
  await panel.getByText("افتح الطلب واضغط «اتصال»").waitFor();
  await page.waitForLoadState("networkidle");
  assert.equal(await panel.getByTestId("help-contact").count(), 0, "no number, no button");
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "detached" });

  await setNumber();
  // A visit of its own: a browser keeps the platform's contact for five minutes.
  const storageState = await page.context().storageState();
  const later = await browser.newContext({ storageState, viewport: { width: 390, height: 800 } });
  await numberShown(await later.newPage());
}

/** The platform's owner writes his numbers in his own settings. */
async function setNumber() {
  const api = jsonRequest(base);
  const request = (path, options) => api(`/api${path}`, options);
  const token = await platformOwnerToken(request, runId);
  const body = { email: `${runId}.help@codiq.test`, phone: NUMBER, whatsapp: NUMBER };
  const set = await request("/platform/settings/contact", { method: "PUT", token, body });
  assert.equal(set.status, 200, JSON.stringify(set.payload));
}

async function numberShown(page) {
  await page.goto(`${HOME}/orders`);
  await page.getByTestId("top-help").click();
  const chat = page.getByTestId("help-whatsapp");
  await chat.waitFor();
  await page.waitForFunction(
    (name) =>
      decodeURIComponent(document.querySelector("[data-testid=help-whatsapp]").href).includes(name),
    `متجر ${runId}`
  );
  const link = decodeURIComponent(await chat.getAttribute("href"));
  assert.ok(link.startsWith(`https://wa.me/${NUMBER.slice(1)}?text=`), link);
  assert.ok(link.includes("«كلّ الطلبات»"), link);
}

/** The platform's numbers are one row each for every suite on this database: none at the start. */
const forgetNumbers = () =>
  prisma.platformSetting.deleteMany({ where: { key: { startsWith: "platform.contact." } } });

try {
  await forgetNumbers();
  await waitUntilUp(`${base}/api/health`);
  const openStore = (data) => createStoreFoundation(data); // as signing up does
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId, openStore });
  browser = opened.browser;
  await walkTheSteps(opened.page, opened.store.id);
  await helpOnPhone(opened.page);

  // ── 4. every screen, on a computer ───────────────────────────────────────
  const signedIn = await opened.page.context().storageState();
  const desk = await browser.newContext({
    storageState: signedIn,
    viewport: { width: 1280, height: 860 },
  });
  const sections = ["", ...MERCHANT_SECTIONS];
  const third = (n) => sections.filter((_, at) => at % 3 === n);
  const wrong = await Promise.all([0, 1, 2].map((n) => explained(desk, third(n))));
  assert.deepEqual(wrong.flat(), []);

  // It stands beside the page, and explains the next one he opens.
  const page = await desk.newPage();
  await page.goto(HOME);
  await page.getByTestId("top-help").click();
  const panel = page.getByTestId("help-panel");
  await panel.getByText("شرح صفحة الرئيسيّة").waitFor();
  assert.equal(await page.getByRole("dialog").count(), 0, "beside the page, not over it");
  await page.getByRole("button", { name: "إنشاء سريع" }).waitFor();
  await page.goto(`${HOME}/orders`);
  await page.getByTestId("top-help").click();
  await panel.getByText("شرح صفحة كلّ الطلبات").waitFor();
  await page.getByTestId("help-close").click();
  await panel.waitFor({ state: "detached" });

  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "start-path browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  bucket.stop();
  await forgetNumbers();
  await prisma.$disconnect();
}
