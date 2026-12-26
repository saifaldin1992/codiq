/**
 * ق-519 on a phone — a store's customer enters by a code and sees his orders here.
 *
 *   1. A guest who ordered opens «ادخل إلى طلباتك», asks for a code, and lands on his orders: his
 *      name, his points, the number, the state, the day and the total; and he chooses a password.
 *   2. A number that ordered nothing reads the same words, and no code opens it.
 *   3. «خروج», then «نسيت كلمة المرور؟»: a code and a new password.
 *   4. By email: the right password of an address not confirmed asks for the code sent to it.
 *   5. The merchant reads what the codes took of his credit.
 *
 * Run: pnpm customer-sign-in:browser
 */
import assert from "node:assert/strict";
import {
  merchantWithStore,
  phoneBrowser,
  signInMerchantOnPage,
} from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { codesFrom, PHONE_CODES } from "./helpers/fake-codes.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const { renderMessage } = await import("../src/notifications/outbox/render.ts");
const runId = `csi${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-5);
const { dbUrl, prisma } = await testDatabase();
const mail = { CODIQ_SMTP_HOST: "127.0.0.1", CODIQ_SMTP_FROM: "no-reply@codiq.test" };
const { web, base } = startWebServer({
  ...{ port: 3379, dbUrl, ...PHONE_CODES },
  env: { ...PHONE_CODES.env, ...mail },
});
const codeTo = codesFrom(web);
const shop = `${base}/store/${runId}`;
const SHOTS = process.env.SHOTS;
const number = (n) => `07${n}${digits}10`;
const e164 = (local) => `+964${local.slice(1)}`;
const EMAIL = `${runId}@shopper.test`;
const PASSWORD = "CustomerPhone!2026";
const NEW = "CustomerPhone!2026new";
const shot = (page, name) =>
  SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

async function codeMailed() {
  for (let tries = 0; tries < 100; tries += 1) {
    const row = await prisma.notificationOutbox.findFirst({ where: { recipient: EMAIL } });
    if (row) return (await renderMessage(row)).body.match(/\d{6}/)[0];
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("no code was mailed");
}

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const { store, email, password } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  const inStore = { storeId: store.id };
  await prisma.store.update({ where: { id: store.id }, data: { loyaltyEnabled: true } });
  const hers = number(70);
  const zainab = await prisma.customer.create({
    data: {
      ...{ ...inStore, fullName: "زينب كاظم", phone: hers, phoneNormalized: e164(hers) },
      isGuest: true,
    },
  });
  for (const [orderNumber, status, totalIqd] of [
    ["1024", "out_for_delivery", 23000],
    ["987", "completed", 18000],
  ])
    await prisma.storeOrder.create({
      data: {
        ...{ ...inStore, customerId: zainab.id, orderNumber: `${runId}-${orderNumber}`, status },
        ...{ customerName: "زينب كاظم", subtotalIqd: totalIqd, totalIqd },
      },
    });
  const opened = await phoneBrowser();
  browser = opened.browser;
  const at = (page, name) => page.getByTestId(`sign-in-${name}`);
  const fits = async (page) =>
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      true,
      "nothing wider than the phone"
    );

  // ── 1. a code, and her orders ────────────────────────────────────────────
  const page = await opened.phone("zainab");
  await page.goto(`${shop}/account/login`);
  await page.getByRole("heading", { name: "ادخل إلى طلباتك" }).waitFor();
  await page.getByText("لا تحتاج حساباً لتطلب. الرمز وحده يكفي.").waitFor();
  await at(page, "phone").fill(hers);
  await shot(page, "sign-in-form");
  await fits(page);
  await at(page, "submit").click();
  await at(page, "code").waitFor();
  const { code } = await codeTo(e164(hers));
  await page.getByText("لم يصلك؟ تقدر تطلب رمزاً جديداً بعد").waitFor();
  await at(page, "code").fill(String((Number(code) + 1) % 1_000_000).padStart(6, "0"));
  await at(page, "enter").click();
  await at(page, "error").getByText("الرمز غير صحيح. بقيت لك ٤ محاولات.").waitFor();
  await shot(page, "sign-in-code");
  await fits(page);
  await at(page, "code").fill(code);
  await at(page, "enter").click();
  await page.waitForURL(`${shop}/account/orders`);
  await page.getByRole("heading", { name: "أهلاً زينب" }).waitFor();
  await page.getByTestId("my-points").getByText("نقطة").waitFor();
  const card = page.getByRole("article").filter({ hasText: `${runId}-1024` });
  await card.getByText("٢٣٬٠٠٠").waitFor();
  assert.equal(await page.getByRole("article").count(), 2);
  await shot(page, "my-orders");
  await fits(page);
  await page.getByTestId("my-orders-set-password").click();
  await page.locator("#guest-password").fill(PASSWORD);
  await page.getByTestId("guest-password-card").getByRole("button").last().click();
  await page.getByTestId("my-orders-set-password").waitFor({ state: "detached" });
  await page.getByTestId("guest-password-card").waitFor({ state: "detached" });

  // ── 2. nobody's number ───────────────────────────────────────────────────
  const stranger = await opened.phone("stranger");
  await stranger.goto(`${shop}/account/login`);
  await at(stranger, "phone").fill(number(71));
  await at(stranger, "submit").click();
  await stranger.getByText("إن كان لهذا الرقم طلب أو حساب هنا").waitFor();
  await at(stranger, "code").fill("123456");
  await at(stranger, "enter").click();
  await at(stranger, "error").getByText("الرمز غير صحيح.").waitFor();

  // ── 3. out, and a password forgotten ─────────────────────────────────────
  await page.getByTestId("my-orders-leave").click();
  await page.waitForURL(shop);
  await prisma.phoneCode.updateMany({
    where: { destination: e164(hers) },
    data: { createdAt: new Date(Date.now() - 60_000) }, // the wait between two is over
  });
  await page.goto(`${shop}/account/login`);
  await at(page, "phone").fill(hers);
  await at(page, "other-way").click();
  await at(page, "password").waitFor();
  await shot(page, "sign-in-password");
  await page.getByTestId("customer-forgot-password").click();
  await at(page, "new-password").fill(NEW);
  const room = await at(page, "new-password").evaluate(
    (field) => parseFloat(getComputedStyle(field).paddingLeft) // the eye stands on this side
  );
  assert.ok(room >= 40, "the letters stop before the eye");
  await at(page, "code").fill((await codeTo(e164(hers), 2)).code);
  await shot(page, "sign-in-forgot");
  await at(page, "enter").click();
  await page.waitForURL(`${shop}/account/orders`);

  // ── 4. her address, and its first code ───────────────────────────────────
  await prisma.customer.update({
    where: { id: zainab.id },
    data: { email: EMAIL, phoneVerifiedAt: null },
  });
  await page.reload();
  await page.getByTestId("confirm-email").waitFor();
  await shot(page, "my-orders-email");
  const tablet = await opened.phone("tablet");
  await tablet.goto(`${shop}/account/login`);
  await at(tablet, "by-email").click();
  await at(tablet, "email").fill(EMAIL);
  await at(tablet, "other-way").click();
  await at(tablet, "password").fill(NEW);
  await at(tablet, "submit").click();
  await at(tablet, "code").fill(await codeMailed());
  await at(tablet, "enter").click();
  await tablet.waitForURL(`${shop}/account/orders`);
  await tablet.getByRole("heading", { name: "أهلاً زينب" }).waitFor();
  assert.equal(await tablet.getByTestId("confirm-email").count(), 0);

  // ── 5. the merchant's credit ─────────────────────────────────────────────
  const merchant = await opened.phone("merchant");
  await signInMerchantOnPage(merchant, base, email, password);
  await merchant.goto(`${base}/merchant/stores/${runId}/dashboard/orders/message-credit`);
  await merchant.getByTestId("credit-entry-sign_in_code").first().waitFor();
  assert.equal(await merchant.getByTestId("credit-entry-sign_in_code").count(), 2);
  await merchant.getByText("رمز دخول زبون").first().waitFor();
  console.log(JSON.stringify({ suite: "customer-sign-in.browser", status: "passed" }));
} finally {
  await browser?.close();
  await prisma.$disconnect();
  killTree(web);
}
