/**
 * ق-518 — the market's account by its number, in a real browser on a phone.
 *
 *   1. Signing up asks for an email as a choice, and works without one.
 *   2. «نسيت كلمة المرور»: the number, the code and a new password; he is signed in, and signs in
 *      again with it.
 *   3. The mailbox is still a way back for who prefers it.
 *   4. The owner finds a number nobody confirmed, frees it, and its account is gone.
 *
 * Run: pnpm market-number:browser
 */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { registerOwner, signInPage } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { codesFrom, PHONE_CODES } from "./helpers/fake-codes.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `mnumui${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({
  ...{ port: 3378, dbUrl, ...PHONE_CODES },
  env: { ...PHONE_CODES.env, CODIQ_ALLOW_OWNER_REGISTRATION: "true" },
});
const codeTo = codesFrom(web);
const digits = String(Date.now()).slice(-6);
const hers = `077${digits}10`;
const wrong = `077${digits}20`;
const e164 = (local) => `+964${local.slice(1)}`;
const FIRST = "MarketNumberUi!2026first";
const SECOND = "MarketNumberUi!2026second";
const SHOTS = process.env.SHOTS;
const shot = (page, name) =>
  SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  const put = (id, value) => page.getByTestId(id).fill(value);
  const press = (id) => page.getByTestId(id).click();

  // ── 1. signing up without an email ───────────────────────────────────────
  await page.goto(`${base}/market/account`);
  await press("market-sign-in-to-register");
  await page.getByText("البريد الإلكتروني (اختياري)").waitFor();
  await page.getByText("تؤكّد رقمك برمز قبل أول طلب").waitFor();
  await put("market-register-name", "زينب كاظم");
  await put("market-register-phone", hers);
  await put("market-register-password", FIRST);
  await shot(page, "register");
  await press("market-register-submit");
  await page.getByTestId("market-account-name").waitFor();
  assert.equal(await page.getByTestId("market-email-confirm-banner").count(), 0);
  await press("market-sign-out");

  // ── 2. a new password by a code ──────────────────────────────────────────
  await press("market-sign-in-forgot");
  await put("market-recover-phone", hers);
  await shot(page, "forgot");
  await press("market-recover-send-whatsapp");
  await page.getByTestId("market-recover-digits").waitFor();
  const { code } = await codeTo(e164(hers));
  await put("market-recover-digits", String((Number(code) + 1) % 1_000_000).padStart(6, "0"));
  await put("market-recover-password", SECOND);
  await press("market-recover-save");
  await page.getByTestId("market-account-error").filter({ hasText: "بقيت لك ٤" }).waitFor();
  await shot(page, "code");
  await put("market-recover-digits", code);
  await press("market-recover-save");
  await page.getByTestId("market-account-name").waitFor();
  await press("market-sign-out");
  await put("market-sign-in-phone", hers);
  await put("market-sign-in-password", SECOND);
  await press("market-sign-in-submit");
  await page.getByTestId("market-account-name").waitFor();
  await press("market-sign-out");

  // ── 3. the mailbox ───────────────────────────────────────────────────────
  await press("market-sign-in-forgot");
  await press("market-recover-by-email");
  await page.getByTestId("market-forgot-email").waitFor();

  // ── 4. the owner frees a number ──────────────────────────────────────────
  await prisma.shopper.create({ data: { phoneNormalized: e164(wrong), passwordHash: "unused" } });
  const owner = { email: `${runId}@codiq.test`, password: "MarketNumberOwner!2026" };
  await registerOwner(base, owner.email, owner.password);
  const desk = await signInPage(browser, base, {
    ...{ path: "/platform/login", ...owner, landing: /dashboard/ },
  });
  desk.on("pageerror", (error) => errors.push(String(error)));
  await desk.goto(`${base}/platform/dashboard/customers`);
  const search = async (phone) => {
    await desk.getByTestId("customers-search").fill(phone);
    // The whole list is up until the search begins: its answer is waited for, not a total.
    const answered = desk.waitForResponse((answer) => answer.url().endsWith(`?q=${phone}`));
    await desk.getByRole("button", { name: "ابحث" }).click();
    await answered;
    await desk.getByTestId("customers-total").waitFor();
  };
  await search(hers);
  await desk
    .getByTestId("customer-row")
    .filter({ hasText: e164(hers) })
    .waitFor();
  assert.equal(await desk.getByTestId("customer-free-number").count(), 0, "hers is confirmed");
  await search(wrong);
  await desk
    .getByTestId("customer-row")
    .filter({ hasText: e164(wrong) })
    .waitFor();
  await desk.getByTestId("customer-free-number").click();
  await desk.getByText("تأكّد أولاً من صاحب الرقم").waitFor();
  await shot(desk, "owner-free");
  await desk.getByRole("dialog").getByRole("button", { name: "حرّر الرقم" }).click();
  await desk.getByText("لا زبائن بهذا البحث.").waitFor();
  const left = await prisma.shopper.count({ where: { phoneNormalized: e164(wrong) } });
  assert.equal(left, 0);

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ suite: "market-number-browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
