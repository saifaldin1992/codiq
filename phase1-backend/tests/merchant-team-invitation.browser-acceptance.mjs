/**
 * Phase 32 (ق-282) in a real browser, on phones:
 *
 *   the owner types, in «فريقي الإداري», the address of someone who already works at another
 *   merchant's store; the screen asks whether he means that person and, confirmed, sends an
 *   invitation — the row says it waits for him. The employee opens the link from his mail, signs
 *   in with his own password, is asked, accepts — and lands on the owner's store as a manager.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { phoneBrowser, signInMerchantOnPage } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";
import { merchantWithListedStore } from "./helpers/market-store.mjs";

const runId = `minvui${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");
const { createPasswordHash } = await import("../src/auth/identity.ts");
const { web, base } = startWebServer({ port: 3307, dbUrl });

let browser;
const storeIds = [];
try {
  await waitUntilUp(`${base}/api/health`);
  const password = "InvitationUi!2026";
  const owner = await merchantWithListedStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+96477${digits}6`.slice(0, 14),
    password,
  });
  const elsewhere = await merchantWithListedStore(prisma, registerMerchantDirect, {
    runId: `${runId}x`,
    phone: `+96478${digits}6`.slice(0, 14),
    password,
  });
  storeIds.push(owner.store.id, elsewhere.store.id);
  // Someone who already works at the other merchant's store, with his own password.
  const employeeEmail = `${runId}.emp@codiq.test`;
  const employeePassword = "HisOwnPassword!2026";
  const employee = await prisma.staff.create({
    data: {
      email: employeeEmail,
      displayName: "سامر",
      passwordHash: await createPasswordHash(employeePassword),
    },
    select: { id: true },
  });
  await prisma.storeStaffMembership.create({
    data: { staffId: employee.id, storeId: elsewhere.store.id, roleCode: "store_staff" },
  });

  const session = await phoneBrowser();
  browser = session.browser;
  const { errors, phone } = session;

  const ownerPage = await phone("owner");
  await signInMerchantOnPage(ownerPage, base, owner.email, password);
  await ownerPage.goto(`${base}/merchant/stores/${owner.store.slug}/dashboard/account/team`);
  const form = ownerPage.getByTestId("merchant-team-add");
  await form.getByPlaceholder("الاسم").fill("سامر");
  await form.getByPlaceholder("البريد الإلكتروني").fill(employeeEmail);
  await form.getByPlaceholder(/كلمة مرور مؤقّتة/).fill("NotUsed123!Strong");
  await form.getByLabel("الدور").selectOption({ label: "مدير" });
  await form.getByRole("button", { name: "إضافة إلى الفريق" }).click();
  const confirm = ownerPage.getByTestId("merchant-team-invite-confirm");
  await confirm.waitFor();
  assert.match(await confirm.innerText(), /إلا إذا قبل بنفسه/);
  await ownerPage.getByTestId("merchant-team-invite").click();
  const row = ownerPage.getByTestId("merchant-team-member").filter({ hasText: employeeEmail });
  await row.getByTestId("merchant-team-invitation").waitFor();
  assert.match(await row.innerText(), /ينتظر قبوله/);
  assert.equal(
    await row.getByRole("button", { name: "إعادة تفعيل" }).count(),
    0,
    "the owner has no switch for an invitation"
  );

  const mail = await prisma.notificationOutbox.findFirstOrThrow({
    where: { eventType: "merchant_team.invited", recipient: employeeEmail },
    select: { payload: true },
  });
  const employeePage = await phone("employee");
  await employeePage.goto(`${base}${mail.payload.loginPath}`);
  await employeePage.locator('input[name="email"]').fill(employeeEmail);
  await employeePage.locator('input[name="password"]').fill(employeePassword);
  await employeePage.keyboard.press("Enter");
  const asked = employeePage.getByTestId("login-invitation");
  await asked.waitFor();
  const { businessName } = await prisma.merchant.findFirstOrThrow({
    where: { stores: { some: { id: owner.store.id } } },
    select: { businessName: true },
  });
  assert.ok((await asked.innerText()).includes(`«${businessName}»`), "he is told who asks");
  await employeePage.getByTestId("login-invitation-accept").click();
  await employeePage.waitForURL((url) =>
    url.pathname.startsWith(`/staff/stores/${owner.store.slug}/`)
  );

  await ownerPage.reload();
  await row.waitFor();
  assert.equal(await row.getByTestId("merchant-team-invitation").count(), 0, "now a member");
  assert.deepEqual(errors, [], "no script errors on either phone");
  console.log(JSON.stringify({ suite: "merchant-team-invitation-browser", ok: true }));
} finally {
  await browser?.close();
  await prisma.store
    .updateMany({ where: { id: { in: storeIds } }, data: { marketStatus: "unlisted" } })
    .catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
}
