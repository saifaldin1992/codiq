/**
 * Marketplace M4 in a real browser, on a phone.
 *
 *   sign up   name, phone, email, password → signed in, «أكّد بريدك» shown; the
 *             mailed link opens the confirm page, one press confirms, the banner
 *             goes; still signed in after a reload;
 *   profile   name and an interest saved;
 *   address   any phone is saved as typed (owner's decision 2026-12-07); the
 *             default address drives «التوصيل إلى» and the product page's
 *             delivery price;
 *   sign out  back to the sign-in form; «نسيت كلمة المرور» answers without
 *             saying whether the address has an account.
 */
import { SHOPPER_TEST_PASSWORD } from "./helpers/market-shopper.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium, devices } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";

const port = 3279;
const base = `http://127.0.0.1:${port}`;
const runId = `m4ui${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const ownPhone = `077${digits}1`.slice(0, 11);
const otherPhone = `078${digits}2`.slice(0, 11);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");
const { openSecret } = await import("../src/auth/secret-box.ts");
const email = `${runId}@codiq.test`;

const web = spawn("node", ["dist/index.js"], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    NODE_ENV: "production",
    PORT: String(port),
    DATABASE_URL: dbUrl,
    CODIQ_POSTGRES_URL: dbUrl,
    CODIQ_PUBLIC_BASE_URL: base,
    CODIQ_NOTIFICATIONS_WORKER: "off",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
// Read and dropped: a pipe nobody drains fills, and the server would stall on its own logging.
web.stdout.resume();
async function waitFor(url) {
  for (let attempt = 0; attempt < 150; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

let browser;
const storeIds = [];
try {
  await waitFor(`${base}/api/health`);
  const registered = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر",
    phone: `+96475${digits}5`.slice(0, 14),
    email: `${runId}@codiq.test`,
    password: "MarketAccountUi!2026",
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const store = await prisma.store.create({
    data: {
      merchantId: registered.payload.account.id,
      name: `متجر ${runId}`,
      slug: `${runId}-a`,
      defaultSubdomain: `${runId}-a`,
      marketStatus: "listed",
      marketStatusAt: new Date(),
      marketListedAt: new Date(),
    },
  });
  storeIds.push(store.id);
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 4000, isEnabled: true },
  });
  const product = await prisma.product.create({
    data: {
      storeId: store.id,
      sku: `${runId}-1`,
      name: `منتج ${runId}`,
      priceIqd: 10000,
      stockQuantity: 5,
    },
  });

  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );
  const page = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));

  // ── sign up, confirm ────────────────────────────────────────────────────────
  await prisma.storefrontRateLimit.deleteMany({ where: { scope: "market_register" } });
  await page.goto(`${base}/market/account`);
  await page.getByTestId("market-sign-in-to-register").click();
  await page.getByTestId("market-register-name").fill("زينب");
  await page.getByTestId("market-register-phone").fill(ownPhone);
  await page.getByTestId("market-register-email").fill(email);
  await page.getByTestId("market-register-password").fill(SHOPPER_TEST_PASSWORD);
  await page.getByTestId("market-register-submit").click();
  await page.getByTestId("market-account-name").waitFor();
  await page.getByTestId("market-email-confirm-banner").waitFor();
  const mail = await prisma.notificationOutbox.findFirstOrThrow({
    where: { eventType: "shopper.email_confirm", recipient: email },
  });
  const link = new URL(openSecret("email-confirm-link", mail.payload.confirmUrlSealed));
  assert.equal(link.pathname, "/market/confirm-email");
  await page.goto(`${base}${link.pathname}${link.search}`);
  await page.getByTestId("market-confirm-email-submit").click();
  await page.getByTestId("market-confirm-email-done").waitFor();
  await page.goto(`${base}/market/account`);
  await page.getByTestId("market-account-name").waitFor();
  assert.equal(
    await page.getByTestId("market-email-confirm-banner").count(),
    0,
    "a confirmed address asks nothing more"
  );
  await page.reload();
  await page.getByTestId("market-account-name").waitFor();

  // ── profile ─────────────────────────────────────────────────────────────────
  // A quick hand: the name is typed the instant the form appears, before React's effects run.
  // The draft once came from an effect, so an edit in that gap spread a copy with no email
  // and the save was refused «البريد مطلوب» (CI on 47aaf9d). Typing from a MutationObserver,
  // in the same task that inserted the form, makes that gap certain.
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const input = document.querySelector('[data-testid="market-info-name"]');
      if (!input) return;
      observer.disconnect();
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      setValue.call(input, "زينب");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  await page.getByTestId("market-account-info-link").click();
  await page.getByTestId("market-info-name").fill("زينب علي");
  await page
    .getByTestId("market-info-interests")
    .getByRole("button", { name: "الإلكترونيات والموبايل" })
    .click();
  // Wait on the save itself: a refusal then fails here with the server's own words, not as a
  // 30-second wait for a notice (CI on 3ab2280 timed out here once and said nothing more).
  const [put] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/market/me") && response.request().method() === "PUT"
    ),
    page.getByTestId("market-info-save").click(),
  ]);
  assert.equal(put.status(), 200, `profile save: ${await put.text()}`);
  await page.getByTestId("market-info-saved").waitFor();
  const shopper = await prisma.shopper.findUniqueOrThrow({
    where: { phoneNormalized: `+964${ownPhone.slice(1)}` },
  });
  assert.equal(shopper.fullName, "زينب علي");
  assert.equal(shopper.interests.length, 1);

  // ── addresses ───────────────────────────────────────────────────────────────
  await page.goto(`${base}/market/account/addresses`);
  await page.getByTestId("market-address-add").click();
  // The name is filled once the signed-in shopper is read; reading the field on the click itself
  // raced that read and failed once on GitHub (2026-11-30) though the screen fills it.
  await page
    .waitForFunction(
      () => document.querySelector('[data-testid="market-address-recipient"]')?.value !== "",
      null,
      { timeout: 10000 }
    )
    .catch(() => undefined);
  assert.equal(
    await page.getByTestId("market-address-recipient").inputValue(),
    "زينب علي",
    "the name is suggested"
  );
  assert.equal(
    await page.getByTestId("market-address-phone").inputValue(),
    ownPhone,
    "the shopper's own phone is suggested"
  );
  await page.getByTestId("market-address-governorate").selectOption("Baghdad");
  await page.getByTestId("market-address-district").selectOption({ label: "الكرادة" });
  await page.getByTestId("market-address-line").fill("شارع ٦٢، بناية ١٤، الطابق ٣");
  await page.getByTestId("market-address-save").click();
  const rows = page.getByTestId("market-addresses").locator("li");
  await rows.filter({ hasText: "البيت" }).waitFor();
  assert.match(
    await rows.filter({ hasText: "البيت" }).innerText(),
    /الافتراضي/,
    "the first address is the default"
  );
  assert.match(
    await page.getByTestId("market-location-button").innerText(),
    /بغداد · الكرادة/,
    "the default address drives «التوصيل إلى»"
  );

  await page.getByTestId("market-address-add").click();
  await page.getByRole("button", { name: "العمل" }).click();
  await page.getByTestId("market-address-phone").fill(otherPhone);
  await page.getByTestId("market-address-governorate").selectOption("Baghdad");
  await page.getByTestId("market-address-district").selectOption({ label: "المنصور" });
  await page.getByTestId("market-address-line").fill("مجمع تجاري، مكتب ٢٠٧");
  await page.getByTestId("market-address-save").click();
  await rows.filter({ hasText: "العمل" }).waitFor();
  assert.equal(await rows.count(), 2);

  // ── delivery price on a product ─────────────────────────────────────────────
  await page.goto(`${base}/market/p/${product.id}`);
  await page.getByTestId("market-delivery-to-me").waitFor();
  assert.match(
    await page.getByTestId("market-delivery-to-me").innerText(),
    /البيت.*٤٬٠٠٠|البيت.*4,000/
  );

  // ── sign out ────────────────────────────────────────────────────────────────
  await page.goto(`${base}/market/account`);
  await page.getByTestId("market-sign-out").click();
  await page.getByTestId("market-sign-in").waitFor();
  await page.reload();
  await page.getByTestId("market-sign-in").waitFor();
  await page.getByTestId("market-sign-in-forgot").click();
  await page.getByTestId("market-forgot-email").fill(email);
  await page.getByTestId("market-forgot-submit").click();
  await page.getByTestId("market-forgot-sent").waitFor();

  assert.deepEqual(errors, [], "no script errors");
  console.log(
    JSON.stringify(
      {
        suite: "market-account-browser",
        status: "passed",
        summary: {
          signUp: true,
          confirmEmail: true,
          persisted: true,
          profile: true,
          addresses: true,
          deliveryQuote: true,
          signOut: true,
          forgot: true,
        },
      },
      null,
      2
    )
  );
} finally {
  await prisma.notificationOutbox
    .deleteMany({ where: { recipient: email } })
    .catch(() => undefined);
  await prisma.shopper
    .deleteMany({ where: { phoneNormalized: { in: [`+964${ownPhone.slice(1)}`] } } })
    .catch(() => undefined);
  if (storeIds.length)
    await prisma.store
      .updateMany({
        where: { id: { in: storeIds } },
        data: { marketStatus: "unlisted", marketStatusAt: new Date() },
      })
      .catch(() => undefined);
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
