/**
 * Messaging slice ر-ج in a real browser, on phones (ق-265):
 *
 *   the merchant signs in, sees «رسائل Codiq» render, adds an employee, opens «رسائل الفريق», writes in the team room, then
 *   picks the employee from «راسل زميلاً» and writes to him alone; the employee signs in to his
 *   own shell and finds both — the room, and the line with its unread mark.
 */
import assert from "node:assert/strict";
import { chromium, devices } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";
import { seedListedStore } from "./helpers/market-store.mjs";

const runId = `teamui${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");
const { web, base } = startWebServer({ port: 3301, dbUrl });

let browser;
const storeIds = [];
const summary = {};
try {
  await waitUntilUp(`${base}/api/health`);
  await prisma.storefrontRateLimit.deleteMany({ where: { scope: { startsWith: "team_message" } } });
  const merchantEmail = `${runId}@codiq.test`;
  const merchantPassword = "TeamMessagesUi!2026";
  const registered = await registerMerchantDirect({
    ownerName: "صاحب المتجر",
    businessName: "متجر الفريق",
    phone: `+96477${digits}3`.slice(0, 14),
    email: merchantEmail,
    password: merchantPassword,
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const { store } = await seedListedStore(prisma, {
    merchantId: registered.payload.account.id,
    testId: runId,
    label: "t",
  });
  storeIds.push(store.id);

  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );
  const errors = [];
  const owner = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage();
  owner.on("pageerror", (error) => errors.push(`owner: ${error}`));
  await owner.goto(`${base}/merchant/login`);
  await owner.getByLabel("البريد الإلكتروني أو رقم الهاتف").fill(merchantEmail);
  await owner.getByLabel("كلمة المرور", { exact: true }).fill(merchantPassword);
  await owner.getByRole("button", { name: "تسجيل الدخول" }).click();
  await owner.waitForURL((url) => url.pathname.startsWith(`/merchant/stores/${store.slug}`));

  // The employee, added the way the team screen adds him (same origin, the owner's session).
  const staffEmail = `${runId}.sara@codiq.test`;
  const staffPassword = "TeamStaffTemp!2026";
  const added = await owner.evaluate(
    async ([slug, email, password]) => {
      const response = await fetch(`/api/merchant/stores/${slug}/team`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email,
          displayName: "سارة",
          temporaryPassword: password,
          roleCode: "store_staff",
        }),
      });
      return response.status;
    },
    [store.slug, staffEmail, staffPassword]
  );
  assert.equal(added, 201);
  // Her first sign-in would make her choose her own password; that is 14-ب's subject, not this.
  await prisma.staff.updateMany({
    where: { email: staffEmail },
    data: { passwordSetByProvisionerAt: null },
  });

  // ر-ب's page sits under /orders/ too; both once fell to the order workspace as «an order id».
  await owner.goto(`${base}/merchant/stores/${store.slug}/dashboard/orders/codiq`);
  await owner.getByTestId("codiq-conversation").waitFor();
  summary.codiqPage = true;
  // The message pages sit under «الطلبات» in the menu, but their header must not
  // describe order handling (it did: «إدارة طلبات متجر الجلسة…» above every chat).
  const headerSays = (page) => page.locator("h1").first().locator("xpath=..").innerText();
  assert.match(await headerSays(owner), /فريق Codiq/);
  await owner.goto(`${base}/merchant/stores/${store.slug}/dashboard/orders/messages`);
  await owner.locator("h1", { hasText: "رسائل الزبائن" }).waitFor();
  assert.match(await headerSays(owner), /محادثات زبائن/);
  await owner.goto(`${base}/merchant/stores/${store.slug}/dashboard/orders/team`);
  await owner
    .getByTestId("team-messages")
    .waitFor()
    .catch(async (error) => {
      await owner.screenshot({ path: process.env.CODIQ_DEBUG_SHOT ?? "/dev/null" });
      throw error;
    });
  assert.match(await headerSays(owner), /غرفة فريق المتجر/);
  summary.messageHeaders = true;
  await owner.getByTestId("team-thread-input").fill("صباح الخير يا فريق، الجرد اليوم.");
  await owner.getByTestId("team-thread-send").click();
  await owner.getByText("صباح الخير يا فريق، الجرد اليوم.").waitFor();
  summary.room = true;
  await owner.getByTestId("team-start").selectOption({ label: "سارة" });
  await owner.getByRole("button", { name: /سارة/ }).waitFor();
  await owner.getByTestId("team-thread-input").fill("سارة، افتحي المحلّ الساعة التاسعة.");
  await owner.getByTestId("team-thread-send").click();
  await owner.getByText("سارة، افتحي المحلّ الساعة التاسعة.").waitFor();
  summary.direct = true;

  const staff = await (await browser.newContext({ ...devices["Pixel 7"] })).newPage();
  staff.on("pageerror", (error) => errors.push(`staff: ${error}`));
  await staff.goto(`${base}/staff/stores/${store.slug}/login`);
  const signedIn = await staff.evaluate(
    async ([slug, email, password]) => {
      const response = await fetch(`/api/auth/staff/stores/${slug}/login`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      return response.status;
    },
    [store.slug, staffEmail, staffPassword]
  );
  assert.equal(signedIn, 200);
  await staff.goto(`${base}/staff/stores/${store.slug}/dashboard/team-messages`);
  await staff.getByText("صباح الخير يا فريق، الجرد اليوم.").waitFor();
  const line = staff.getByRole("button", { name: /صاحب المتجر/ });
  assert.equal((await line.innerText()).includes("1"), true, "her line is marked unread");
  await line.click();
  await staff.getByText("سارة، افتحي المحلّ الساعة التاسعة.").waitFor();
  summary.employeeReads = true;

  assert.deepEqual(errors, [], "no script errors on either phone");
  console.log(JSON.stringify({ suite: "team-messages-browser", ok: true, summary }, null, 2));
} finally {
  await browser?.close();
  await prisma.store
    .updateMany({ where: { id: { in: storeIds } }, data: { marketStatus: "unlisted" } })
    .catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
}
