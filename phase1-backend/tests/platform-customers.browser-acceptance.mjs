/**
 * و-2 / و-3 (ق-366) in a real browser — the owner's «زبائن المنصّة».
 *
 *   1. The owner's menu has a «الزبائن» group whose entry opens the page.
 *   2. A search by the phone as people type it (07…) finds the one row: the phone, its internal
 *      number, its store and order counts, and its market account.
 *   3. The internal number opens the customer in full: the phone, the store it bought from and
 *      the name it gave there, its market account; «رجوع» returns to the list.
 *   4. The export link carries the search.
 *   5. On a phone the page does not scroll sideways (the table scrolls inside its frame).
 *
 * Run: pnpm platform-customers:browser
 */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { merchantWithStore, registerOwner, signInPage } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `pcuui${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({
  port: 3317,
  dbUrl,
  env: { CODIQ_ALLOW_OWNER_REGISTRATION: "true" },
});
const digits = String(Date.now()).slice(-8);
const phone = `+96477${digits}`;
const local = `077${digits}`;
let browser;
let storeId;
const summary = {};
try {
  await waitUntilUp(`${base}/api/health`);
  const { store } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+96478${digits}`,
  });
  storeId = store.id;
  const customer = await prisma.customer.create({
    data: { storeId, fullName: "زبون المتصفّح", isGuest: true, phone, phoneNormalized: phone },
  });
  await prisma.storeOrder.create({
    data: {
      storeId,
      customerId: customer.id,
      orderNumber: `${runId}-1`,
      status: "new",
      source: "storefront",
      customerName: customer.fullName,
      subtotalIqd: 10000,
      totalIqd: 10000,
    },
  });
  await prisma.shopper.create({
    data: { phoneNormalized: phone, fullName: "متسوّق المتصفّح", phoneVerifiedAt: new Date() },
  });
  const { id: internalId } = await prisma.customerIdentity.findUniqueOrThrow({
    where: { phoneNormalized: phone },
  });

  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );
  const ownerEmail = `${runId}-owner@codiq.test`;
  const ownerPassword = "OwnerCustomers123!Strong";
  await registerOwner(base, ownerEmail, ownerPassword);
  const errors = [];
  const page = await signInPage(browser, base, {
    path: "/platform/login",
    email: ownerEmail,
    password: ownerPassword,
    landing: /dashboard/,
  });
  page.on("pageerror", (error) => errors.push(String(error)));

  // ---------- 1. its own group in the owner's menu ----------
  await page.getByRole("button", { name: "الزبائن", exact: true }).first().click();
  await page.getByRole("button", { name: "كلّ الزبائن" }).first().click();
  await page.waitForURL((url) => url.pathname === "/platform/dashboard/customers");
  await page.getByTestId("platform-customers").waitFor();
  summary.menu = true;

  // ---------- 2. found as typed ----------
  await page.getByTestId("customers-search").fill(local);
  await page.getByRole("button", { name: "ابحث" }).click();
  await page.waitForFunction(
    () => document.querySelectorAll('[data-testid="customer-row"]').length === 1
  );
  const row = page.getByTestId("customer-row");
  const cells = await row.locator("td").allInnerTexts();
  assert.equal(cells[0], phone);
  assert.equal(cells[1], internalId.slice(0, 8));
  assert.deepEqual(cells.slice(2, 5), ["١", "١", "نعم"]);
  summary.search = cells.slice(0, 5);

  // ---------- 4. the export carries the search ----------
  const href = await page.getByTestId("customers-export").getAttribute("href");
  assert.equal(href, `/api/platform/customers/export.csv?q=${local}`);

  // ---------- 3. the internal number in full, and back ----------
  await page.getByTestId("customer-open").click();
  await page.getByTestId("customer-identity").waitFor();
  assert.equal(await page.getByTestId("identity-phone").innerText(), phone);
  await page.getByTestId("identity-store").waitFor();
  const store1 = await page.getByTestId("identity-store").locator("td").allInnerTexts();
  assert.deepEqual(store1.slice(0, 2), [store.name, "زبون المتصفّح"]);
  assert.match(await page.getByTestId("identity-market").innerText(), /متسوّق المتصفّح/);
  await page.getByRole("button", { name: "رجوع إلى القائمة" }).click();
  await page.getByTestId("platform-customers").waitFor();
  summary.detail = true;

  // ---------- 5. a phone does not scroll sideways ----------
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId("platform-customers").waitFor();
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  assert.ok(sideways <= 1, `the page scrolls ${sideways}px sideways on a phone`);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ suite: "platform-customers-browser", status: "passed", summary }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.shopper.deleteMany({ where: { phoneNormalized: phone } }).catch(() => undefined);
  await prisma.$disconnect();
}
