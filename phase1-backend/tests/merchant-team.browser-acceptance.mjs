/**
 * Phase 32 (ق-276) in a real browser, on phones:
 *
 *   the owner opens «فريقي الإداري», adds an accountant and a manager through the form and sees
 *   both listed; the accountant signs in at a store's staff door and lands on the finance page,
 *   with nothing of the store in his menu; the manager sees the merchant's stores in his sidebar
 *   and moves to the second one.
 */
import assert from "node:assert/strict";
import { chromium, devices } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { signInMerchantOnPage } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";
import { seedListedStore } from "./helpers/market-store.mjs";

const runId = `mteamui${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");
const { web, base } = startWebServer({ port: 3303, dbUrl });

let browser;
const storeIds = [];
const summary = {};
try {
  await waitUntilUp(`${base}/api/health`);
  const merchantEmail = `${runId}@codiq.test`;
  const password = "MerchantTeamUi!2026";
  const registered = await registerMerchantDirect({
    ownerName: "صاحب المتجر",
    businessName: "تاجر الفريق",
    phone: `+96477${digits}4`.slice(0, 14),
    email: merchantEmail,
    password,
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const merchantId = registered.payload.account.id;
  const stores = [];
  for (const label of ["a", "b"]) {
    const { store } = await seedListedStore(prisma, { merchantId, testId: runId, label });
    stores.push(store);
    storeIds.push(store.id);
  }

  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );
  const errors = [];
  const phone = async (device, who) => {
    const page = await (await browser.newContext({ ...devices[device] })).newPage();
    page.on("pageerror", (error) => errors.push(`${who}: ${error}`));
    return page;
  };
  const owner = await phone("iPhone 13", "owner");
  await signInMerchantOnPage(owner, base, merchantEmail, password);
  await owner.goto(`${base}/merchant/stores/${stores[0].slug}/dashboard/account/team`);
  const form = owner.getByTestId("merchant-team-add");
  const add = async (name, email, role) => {
    await form.getByPlaceholder("الاسم").fill(name);
    await form.getByPlaceholder("البريد الإلكتروني").fill(email);
    await form.getByPlaceholder(/كلمة مرور مؤقّتة/).fill("Provision123!");
    await form.getByLabel("الدور").selectOption({ label: role });
    await form.getByRole("button", { name: "إضافة إلى الفريق" }).click();
    await owner.getByTestId("merchant-team-member").filter({ hasText: name }).waitFor();
  };
  const accountantEmail = `${runId}.acc@codiq.test`;
  const managerEmail = `${runId}.mgr@codiq.test`;
  await add("حسن المحاسب", accountantEmail, "محاسب");
  await add("ليلى المديرة", managerEmail, "مدير");
  assert.equal(await owner.getByTestId("merchant-team-member").count(), 2);
  summary.ownerAdds = true;
  // The first sign-in would make each choose his own password; that is 14-ب's subject, not this.
  await prisma.staff.updateMany({
    where: { email: { in: [accountantEmail, managerEmail] } },
    data: { passwordSetByProvisionerAt: null },
  });

  const signIn = async (page, email) => {
    await page.goto(`${base}/staff/stores/${stores[0].slug}/login`);
    const redirectTo = await page.evaluate(
      async ([slug, address]) => {
        const response = await fetch(`/api/auth/staff/stores/${slug}/login`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: address, password: "Provision123!" }),
        });
        return (await response.json()).redirectTo;
      },
      [stores[0].slug, email]
    );
    await page.goto(`${base}${redirectTo}`);
    return redirectTo;
  };
  const accountant = await phone("Pixel 7", "accountant");
  assert.match(await signIn(accountant, accountantEmail), /\/dashboard\/finance$/);
  await accountant.locator("h1", { hasText: "الماليّة" }).waitFor();
  // The report answered him: the empty ledger, not a refusal.
  await accountant.getByTestId("merchant-finance-empty").first().waitFor();
  assert.equal(await accountant.getByTestId("staff-nav-products").count(), 0, "no store menu");
  assert.equal(await accountant.getByTestId("staff-nav-team-messages").count(), 0);
  summary.accountantFinance = true;

  const manager = await phone("Pixel 7", "manager");
  await signIn(manager, managerEmail);
  // On a phone the menu is a drawer: the manager opens it to find his stores.
  await manager.getByRole("button", { name: "فتح القائمة" }).click();
  await manager.getByTestId("staff-nav-products").last().waitFor();
  const switcher = manager.getByTestId("team-store-switch").last();
  await switcher.selectOption(stores[1].slug);
  await manager.waitForURL((url) => url.pathname.startsWith(`/staff/stores/${stores[1].slug}/`));
  await manager.getByTestId("staff-nav-products").first().waitFor({ state: "attached" });
  summary.managerSwitches = true;

  // 21-هـ: removing asks in the app's own dialog — «إلغاء» keeps him, «إزالة» removes him.
  const members = owner.getByTestId("merchant-team-member");
  const accountantRow = members.filter({ hasText: "حسن المحاسب" });
  await accountantRow.getByRole("button", { name: "إزالة" }).click();
  assert.match(await owner.getByTestId("confirm-dialog").innerText(), /حسن المحاسب/);
  await owner.getByTestId("confirm-cancel").click();
  await owner.getByTestId("confirm-dialog").waitFor({ state: "detached" });
  assert.equal(await members.count(), 2, "cancelling keeps the member");
  await accountantRow.getByRole("button", { name: "إزالة" }).click();
  await owner.getByTestId("confirm-accept").click();
  await accountantRow.waitFor({ state: "detached" });
  assert.equal(await members.count(), 1, "confirming removes him");
  summary.removeAsksFirst = true;

  assert.deepEqual(errors, [], "no script errors on any phone");
  console.log(JSON.stringify({ suite: "merchant-team-browser", ok: true, summary }, null, 2));
} finally {
  await browser?.close();
  await prisma.store
    .updateMany({ where: { id: { in: storeIds } }, data: { marketStatus: "unlisted" } })
    .catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
}
