/**
 * Phase 33 (ق-279) in a real browser, on a phone:
 *
 *   the merchant opens «مجموعات المتجر», creates «عروض العيد», finds his product by name and adds
 *   it; the shopper opens the store's front page and sees a rail under that title with the
 *   product in it.
 */
import assert from "node:assert/strict";
import { chromium, devices } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { signInMerchantOnPage } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";
import { merchantWithListedStore } from "./helpers/market-store.mjs";

const runId = `scollui${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");
const { web, base } = startWebServer({ port: 3305, dbUrl });

let browser;
const storeIds = [];
try {
  await waitUntilUp(`${base}/api/health`);
  const password = "CollectionsUi!2026";
  const {
    email: merchantEmail,
    store,
    product,
  } = await merchantWithListedStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+96478${digits}4`.slice(0, 14),
    password,
  });
  storeIds.push(store.id);

  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );
  const errors = [];
  const phone = async (who) => {
    const page = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage();
    page.on("pageerror", (error) => errors.push(`${who}: ${error}`));
    return page;
  };

  const merchant = await phone("merchant");
  await signInMerchantOnPage(merchant, base, merchantEmail, password);
  await merchant.goto(`${base}/merchant/stores/${store.slug}/dashboard/settings/collections`);
  const form = merchant.getByTestId("store-collection-add");
  await form.getByLabel("اسم مجموعة جديدة").fill("عروض العيد");
  await form.getByRole("button", { name: "مجموعة جديدة" }).click();
  const card = merchant.getByTestId("store-collection");
  await card.waitFor();
  await card.getByLabel("ابحث عن منتجٍ لإضافته").fill(product.name);
  await card.getByRole("button", { name: product.name }).click();
  await card.locator("ol li").filter({ hasText: product.name }).waitFor();

  const shopper = await phone("shopper");
  await shopper.goto(`${base}/store/${store.slug}`);
  const rail = shopper.getByTestId("home-collection-rail");
  await rail.waitFor();
  assert.equal(await rail.getAttribute("aria-label"), "عروض العيد", "the rail carries its title");
  await rail.getByText(product.name).first().waitFor();

  assert.deepEqual(errors, [], "no script errors on either phone");
  console.log(JSON.stringify({ suite: "store-collections-browser", ok: true }));
} finally {
  await browser?.close();
  await prisma.store
    .updateMany({ where: { id: { in: storeIds } }, data: { marketStatus: "unlisted" } })
    .catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
}
