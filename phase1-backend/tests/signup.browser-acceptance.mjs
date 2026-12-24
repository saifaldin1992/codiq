/**
 * ق-501, ق-502 — a merchant signs up from his phone and reaches his dashboard.
 *
 *   1. The home page: what he starts with, in the numbers of the plans themselves, the same there,
 *      in the questions, on the sign-up page and on his own plan's page. Nothing on it leads to
 *      the platform's own desk.
 *   2. Six boxes. The link is written from the store's name and marked free; what is wrong is said
 *      under its box and what he wrote stays.
 *   3. He is inside at once: three questions, then his dashboard, and no sign-in between them.
 *   4. A plan chosen on the home page is asked for in his name.
 *   5. One who waits for the owner's decision is told so.
 *   6. The status page says it could not be read when its answer is an error.
 *
 * Run: pnpm signup:browser
 */
import assert from "node:assert/strict";
import { phoneBrowser } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `sb${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3379, dbUrl });
const { createStoreFoundation } = await import("../src/services/store-bootstrap.service.ts");
const PASSWORD = "SignupPass!2026Strong";
const arabic = (n) => new Intl.NumberFormat("ar-IQ-u-nu-arab").format(n);
const oneLine = (text) => text.replace(/\s+/g, " ").trim();
let browser;

const setMode = (value) =>
  prisma.platformSetting.upsert({
    where: { key: "merchant_self_registration_mode" },
    create: { key: "merchant_self_registration_mode", value },
    update: { value },
  });
const digits = () => `077${String(Date.now()).slice(-8)}`;
const box = (page, name) => page.getByTestId(`signup-${name}`);
/** No page of these scrolls sideways on a phone. */
const fits = async (page) => {
  const [seen, wide] = await page.evaluate(() => [
    document.documentElement.clientWidth,
    document.documentElement.scrollWidth,
  ]);
  assert.ok(wide <= seen, `${page.url()} is ${wide} wide on a screen of ${seen}`);
};

async function fillSignup(page, { store, slug, phone, email, password = PASSWORD }) {
  await box(page, "store-name").fill(store);
  if (slug) await box(page, "store-slug").fill(slug);
  await box(page, "owner-name").fill("نسمة علي");
  await box(page, "phone").fill(phone);
  await box(page, "email").fill(email);
  await box(page, "password").fill(password);
}

/** The lines of the free month and of the plan after it, as the plans are published now. */
async function promised() {
  const { plans, trial } = await (await fetch(`${base}/api/public/plans`)).json();
  const free = plans.find((plan) => plan.isDefault);
  return {
    month: `أول شهر مجاني على باقة ${trial.planName}`,
    products: arabic(free.limits.max_products),
    orders: arabic(free.limits.max_monthly_orders),
    another: plans.find((plan) => !plan.isDefault && plan.code !== trial.planCode),
  };
}

async function homePage(page, offer) {
  await page.goto(`${base}/`);
  await page.getByTestId("nav-signup").waitFor();
  const desk = page.locator('a[href^="/platform/login"]');
  assert.equal(await desk.count(), 0);
  assert.equal(await page.getByText("لوحة المنصة").count(), 0, "his page, not the platform's");
  const closing = page.getByTestId("closing-signup");
  await closing.scrollIntoViewIfNeeded();
  const facts = oneLine(await page.getByTestId("offer-facts-card").innerText());
  const question = page.locator("#faq, section").filter({ hasText: "هل أحتاج بطاقة" }).last();
  const answers = oneLine(await question.evaluate((node) => node.textContent));
  for (const said of [offer.month, `${offer.products} منتجات`, `${offer.orders} طلبات`]) {
    assert.ok(facts.includes(said), `«${said}» in «${facts}»`);
    assert.ok(answers.includes(said), `the same in the questions: «${said}»`);
  }
  await fits(page);
  await page.getByTestId("hero-signup").click();
  await page.waitForURL(`${base}/signup`);
  await page.getByTestId("signup-form").waitFor();
  const again = oneLine(await page.getByTestId("offer-facts-card").innerText());
  assert.equal(again, facts, "and the same on the sign-up page");
}

async function wrongThenRight(page, taken) {
  // Nothing written: every box says what it needs, and none is lost.
  await box(page, "submit").click();
  await page.getByText("٦ خانات تحتاج تصحيحاً. ما كتبته محفوظ في مكانه.").waitFor();
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute("name")),
    "storeName"
  );

  await fillSignup(page, {
    store: "نسمة",
    slug: taken,
    phone: "0770 123",
    email: `${runId}@codiq.test`,
  });
  await page.getByTestId("signup-store-slug-problem").getByText("هذا الرابط مستعمل.").waitFor();
  await box(page, "submit").click();
  await page.getByText("خانتان تحتاجان تصحيحاً. ما كتبته محفوظ في مكانه.").waitFor();
  await page.getByTestId("signup-phone-problem").getByText("الرقم ناقص.").waitFor();
  assert.equal(await box(page, "email").inputValue(), `${runId}@codiq.test`, "kept");
  assert.equal(await box(page, "password").inputValue(), PASSWORD, "kept");

  // The free one like it is one press away; the digits of an Arabic keyboard are digits.
  await page.getByTestId("signup-slug-try").click();
  assert.equal(await box(page, "store-slug").inputValue(), `${taken}-shop`);
  await page.getByTestId("signup-slug-free").waitFor();
  await box(page, "phone").fill(digits().replace(/\d/g, (one) => "٠١٢٣٤٥٦٧٨٩"[one]));
  await fits(page);
}

async function straightIn(page, slug) {
  const asked = [];
  page.on("request", (request) => {
    if (/\/api\/auth\//.test(request.url()) && request.method() === "POST")
      asked.push(request.url());
  });
  await box(page, "submit").click();
  await page.waitForURL(`${base}/signup/ready/${slug}`);
  await page.getByText("متجرك جاهز").waitFor();
  await fits(page);
  await page.getByTestId("survey-business-type").selectOption("عطور");
  await page.getByTestId("survey-channel-instagram").check({ force: true });
  await page.getByTestId("survey-orders-1-50").check({ force: true });
  await page.getByTestId("signup-enter").click();
  await page.waitForURL(`${base}/merchant/stores/${slug}/dashboard`);
  await page.getByTestId("merchant-home").waitFor();
  assert.deepEqual(asked, [], "he typed his password once");
  const store = await prisma.store.findUniqueOrThrow({
    where: { slug },
    select: { businessType: true, merchant: { select: { signupChannels: true, phone: true } } },
  });
  assert.equal(store.businessType, "عطور");
  assert.deepEqual(store.merchant.signupChannels, ["instagram"]);
  assert.match(store.merchant.phone, /^\+9647\d{9}$/);
}

try {
  await waitUntilUp(`${base}/api/health`);
  await setMode("auto");
  const offer = await promised();
  const taken = `${runId}-taken`;
  const holder = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر",
    phone: `+964771${String(Date.now()).slice(-7)}`,
    email: `${runId}.holder@codiq.test`,
    password: PASSWORD,
  });
  assert.equal(holder.status, 201, JSON.stringify(holder.payload));
  await createStoreFoundation({
    merchantId: holder.payload.account.id,
    name: "متجر",
    slug: taken,
    defaultSubdomain: taken,
  });

  const opened = await phoneBrowser();
  browser = opened.browser;
  const page = await opened.phone("new merchant");
  await homePage(page, offer);

  // The link is written for him from the name, and marked free.
  await box(page, "store-name").fill(`Nesma ${runId}`);
  await page.getByTestId("signup-slug-free").waitFor();
  assert.equal(await box(page, "store-slug").inputValue(), `nesma-${runId}`);
  await box(page, "store-slug").fill("");
  await box(page, "store-name").fill("");

  await wrongThenRight(page, taken);
  await straightIn(page, `${taken}-shop`);
  await page.goto(`${base}/merchant/stores/${taken}-shop/dashboard/settings/subscription`);
  await page.getByText(offer.month.replace("أول شهر مجاني على باقة ", "")).first().waitFor();

  // ── 4. the plan he chose, asked for in his name ──────────────────────────
  const chooser = await opened.phone("chooser");
  await chooser.goto(`${base}/`);
  await chooser
    .getByTestId(`landing-plan-${offer.another.code}`)
    .getByRole("button")
    .last()
    .click();
  await chooser.waitForURL(`**/signup?plan=${offer.another.code}`);
  await chooser.getByTestId("selected-plan-chip").getByText(offer.another.name).waitFor();
  await fillSignup(chooser, {
    store: "عطور الورد",
    slug: `${runId}-rose`,
    phone: digits(),
    email: `${runId}.rose@codiq.test`,
  });
  await box(chooser, "submit").click();
  await chooser.getByTestId("signup-plan-asked").getByText("وصلنا طلبك").waitFor();
  const request = await prisma.planUpgradeRequest.findFirstOrThrow({
    where: { merchant: { email: `${runId}.rose@codiq.test` } },
    select: { requestedPlan: { select: { code: true } } },
  });
  assert.equal(request.requestedPlan.code, offer.another.code);
  await chooser.getByTestId("signup-skip").click();
  await chooser.waitForURL(`${base}/merchant/stores/${runId}-rose/dashboard`);

  // ── 5. waiting for a decision ────────────────────────────────────────────
  await setMode("manual");
  const waiter = await opened.phone("waiter");
  await waiter.goto(`${base}/signup`);
  await fillSignup(waiter, {
    store: "متجر ينتظر",
    slug: `${runId}-waits`,
    phone: digits(),
    email: `${runId}.waits@codiq.test`,
  });
  await box(waiter, "submit").click();
  await waiter.getByTestId("signup-pending").getByText("طلبك قيد المراجعة").waitFor();
  await waiter.getByTestId("signup-pending").getByText(`${runId}-waits`).waitFor();

  // ── 6. an error is not a status ──────────────────────────────────────────
  const visitor = await opened.phone("visitor");
  await visitor.route("**/api/public/status", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "خطأ" } }),
    })
  );
  await visitor.goto(`${base}/status`);
  await visitor.getByRole("alert").waitFor();
  assert.ok(await visitor.getByRole("heading", { level: 1 }).isVisible(), "the page stands");

  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "signup browser", status: "passed" }));
} finally {
  await setMode("auto");
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
