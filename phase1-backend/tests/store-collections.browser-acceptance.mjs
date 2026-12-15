/**
 * Phase 33 (ق-279) in a real browser, on a phone:
 *
 *   the merchant opens «مجموعات المتجر», creates «عروض العيد», and in the one product picker (ك-9)
 *   finds his product by name, a second one by its category, sees «2 محدّد», puts the second
 *   first and saves; the shopper opens the store's front page and sees a rail under that title
 *   with the products in that order.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { phoneBrowser, signInMerchantOnPage } from "./helpers/browser-session.mjs";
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
  const category = await prisma.productCategory.create({
    data: { storeId: store.id, name: "عطور", normalizedName: "عطور" },
  });
  const perfume = await prisma.product.create({
    data: {
      storeId: store.id,
      sku: `${runId}-B`,
      name: "عطر المساء",
      priceIqd: 9000,
      stockQuantity: 3,
      categoryId: category.id,
    },
  });
  // Twenty newer products in the same category put «عطر المساء» on the picker's second page.
  await prisma.product.createMany({
    data: Array.from({ length: 20 }, (_, index) => ({
      storeId: store.id,
      sku: `${runId}-F${index}`,
      name: `عطر رقم ${index + 1}`,
      priceIqd: 5000,
      stockQuantity: 1,
      categoryId: category.id,
      createdAt: new Date(Date.now() + 1000 + index),
    })),
  });

  const session = await phoneBrowser();
  browser = session.browser;
  const { errors, phone } = session;

  const merchant = await phone("merchant");
  await signInMerchantOnPage(merchant, base, merchantEmail, password);
  await merchant.goto(`${base}/merchant/stores/${store.slug}/dashboard/settings/collections`);
  const form = merchant.getByTestId("store-collection-add");
  await form.getByLabel("اسم مجموعة جديدة").fill("عروض العيد");
  await form.getByRole("button", { name: "مجموعة جديدة" }).click();
  const card = merchant.getByTestId("store-collection");
  await card.waitFor();
  await card.getByTestId("collection-pick").click();
  const picker = merchant.getByTestId("product-picker");
  const candidate = (name) => picker.getByTestId("picker-candidate").filter({ hasText: name });
  await picker.getByTestId("picker-search").fill(product.name);
  await candidate(product.name).click();
  await picker.getByTestId("picker-search").fill("");
  await picker.getByTestId("picker-category").selectOption(category.id);
  await candidate(product.name).waitFor({ state: "detached" });
  await picker.getByTestId("picker-more").click();
  await candidate(perfume.name).click();
  await picker.getByTestId("picker-count").filter({ hasText: "2 محدّد" }).waitFor();
  const chosen = picker.getByTestId("picker-chosen-item");
  await chosen.nth(1).getByRole("button", { name: "أعلى" }).click();
  await chosen.first().filter({ hasText: perfume.name }).waitFor();
  await picker.getByTestId("picker-done").click();
  await picker.waitFor({ state: "detached" });
  const rows = card.locator("ol li");
  await rows.nth(1).filter({ hasText: product.name }).waitFor();
  await rows.first().filter({ hasText: perfume.name }).waitFor();
  // م-7: the collection is also a campaign page, linked from the store menu once switched on.
  const menuSwitch = card.getByTestId("collection-menu");
  await menuSwitch.click();
  await merchant.waitForFunction(
    () => document.querySelector('[data-testid="collection-menu"]')?.ariaPressed === "true"
  );

  const shopper = await phone("shopper");
  await shopper.goto(`${base}/store/${store.slug}`);
  const rail = shopper.getByTestId("home-collection-rail");
  await rail.waitFor();
  assert.equal(await rail.getAttribute("aria-label"), "عروض العيد", "the rail carries its title");
  await rail.getByText(product.name).first().waitFor();
  const railText = await rail.innerText();
  assert.ok(
    railText.indexOf(perfume.name) < railText.indexOf(product.name),
    "the rail keeps the order picked"
  );
  await shopper.getByTestId("storefront-menu").click();
  await shopper.getByTestId("drawer-campaigns").getByRole("link", { name: "عروض العيد" }).click();
  await shopper.waitForURL(/\/collections\/[0-9a-f-]{36}$/);
  const campaign = shopper.getByTestId("campaign-page");
  await campaign.getByRole("heading", { name: "عروض العيد" }).waitFor();
  const pageText = await campaign.innerText();
  assert.ok(pageText.indexOf(perfume.name) < pageText.indexOf(product.name), "the page keeps it");
  await shopper.screenshot({
    path: `${process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/home/ubuntu"}/m7-campaign-page.png`,
  });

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
