/**
 * Platform review — a store screen opened by its unscoped path says which store it needs.
 *
 * `/merchant/dashboard/…` is a real address: the server's own redirect after a first sign-in
 * names one, and the home screen builds them before it knows the store. Walking every screen
 * in a browser found nine screens that read one store and, opened that way, called
 * `/api/merchant/stores//…` (an empty store) and showed «The requested resource was not
 * found». M-06 keeps the rule — no default store is guessed — so each now says to pick a
 * store, and calls nothing. The walk also found the settlements screen's date range running
 * 54px past a phone; it wraps now. And the headers above working screens called them a
 * skeleton («هيكل», «تجريبي») — audit 16-20-59 / D-83 — and say what the screen does now.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";

const port = 3297;
const base = `http://127.0.0.1:${port}`;
const runId = `scoped${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");

const { web } = startWebServer({ port, dbUrl });

// the nine screens the walk found, each opened by its unscoped path
const SCREENS = [
  "products/market",
  "products/reviews",
  "products/forecast",
  "products/market-deals",
  "products/market-reels",
  "orders/returns",
  "orders/support-tickets",
  "marketing/monthly",
  "marketing/reports",
];

let browser;
const storeIds = [];
try {
  await waitUntilUp(`${base}/api/health`);
  const email = `${runId}@codiq.test`;
  const password = "ScopedPath!2026Strong";
  const registered = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر",
    phone: `+96477${digits}5`.slice(0, 14),
    email,
    password,
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const store = await prisma.store.create({
    data: {
      merchantId: registered.payload.account.id,
      name: `متجر ${runId}`,
      slug: runId,
      defaultSubdomain: runId,
    },
  });
  storeIds.push(store.id);

  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );
  const page = await (
    await browser.newContext({ viewport: { width: 390, height: 844 } })
  ).newPage();
  const emptyStore = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/merchant/stores//")) emptyStore.push(request.url());
  });
  await page.goto(`${base}/merchant/login`);
  await page.locator('input[name="identifier"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/merchant\/stores\/[^/]+\/dashboard/);

  for (const screen of SCREENS) {
    await page.goto(`${base}/merchant/dashboard/${screen}`);
    await page.getByText("اختر متجراً من «متاجري» لفتح هذه الشاشة").waitFor({ timeout: 15000 });
    await page.waitForLoadState("networkidle");
    assert.doesNotMatch(
      await page.locator("body").innerText(),
      /requested resource was not found/i,
      `${screen}: no «not found» for a store the merchant has`
    );
  }
  // the screens that already refused an unscoped path did it in code words («store-slug»)
  for (const screen of [
    "orders",
    "products",
    "marketing/coupons",
    "settings/pos",
    "customers/add",
  ]) {
    await page.goto(`${base}/merchant/dashboard/${screen}`);
    await page.getByText("«متاجري»").first().waitFor({ timeout: 15000 });
    assert.doesNotMatch(await page.locator("body").innerText(), /slug/i, `${screen}: plain words`);
  }
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/orders/settlements`);
  await page.locator('input[type="date"]').first().waitFor();
  const past = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(past <= 1, `settlements: ${past}px past a phone's width`);
  // 16-20-59 / D-83: a working screen's header no longer calls itself a skeleton or a demo
  for (const screen of ["orders/settlements", "products/forecast", "marketing/coupons", "stores"]) {
    await page.goto(`${base}/merchant/stores/${runId}/dashboard/${screen}`);
    await page.waitForLoadState("networkidle");
    assert.doesNotMatch(
      await page.locator("main, body").first().innerText(),
      /هيكل|تجريبي|جاهزة للربط|Placeholder/,
      `${screen}: the header tells the truth`
    );
  }
  assert.deepEqual(emptyStore, [], "no request names an empty store");

  // ل-11: an empty store's lists say what is missing and offer the first step as a button.
  const firstStep = async (screen, testId) => {
    await page.goto(`${base}/merchant/stores/${runId}/dashboard/${screen}`);
    await page.getByTestId(testId).getByTestId("empty-state-action").click();
  };
  await firstStep("products", "products-empty");
  await page.waitForURL(/\/dashboard\/products\/add$/);
  await firstStep("customers", "customers-empty");
  await page.waitForURL(/\/dashboard\/customers\/add$/);
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/products`);
  await page.getByTestId("products-empty").waitFor();
  await page.screenshot({
    path: `${process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/home/ubuntu"}/l11-products-empty.png`,
  });
  await firstStep("marketing/coupons", "coupons-empty");
  await page.waitForFunction(() => document.activeElement?.id === "coupon-code");

  // Platform review, second walk (2026-12-04): what a merchant read that was ours, not his.
  const product = await prisma.product.create({
    data: { storeId: store.id, sku: `${runId}-P`, name: "منتج", priceIqd: 1000, stockQuantity: 5 },
  });
  await prisma.inventoryMovement.create({
    data: { storeId: store.id, productId: product.id, delta: 5, reason: "initial_stock" },
  });
  const words = async (screen, testId) => {
    await page.goto(`${base}/merchant/stores/${runId}/dashboard/${screen}`);
    if (testId) await page.getByTestId(testId).first().waitFor({ timeout: 15000 });
    await page.waitForLoadState("networkidle");
    return page.locator("body").innerText();
  };
  const movements = await words("products/inventory");
  assert.match(movements, /رصيد افتتاحي/, "inventory: the opening stock says so in Arabic");
  assert.doesNotMatch(movements, /initial_stock/, "inventory: no reason code");
  assert.doesNotMatch(
    await words("settings/config", "config-stores.max"),
    /stores\.max|orders\.monthly_max|checkout\.guest_allowed/,
    "config: the setting names, not their keys"
  );
  assert.doesNotMatch(
    await words("settings/store"),
    /vector|مكتبة توليد/,
    "store settings: no note to ourselves"
  );
  // the best sellers' table ran 60px past a phone: a grid item grows to its table's min width
  await page.route("**/analytics/top-products?**", (route) =>
    route.fulfill({
      json: {
        products: Array.from({ length: 5 }, (_, i) => ({
          productId: null,
          variantId: null,
          productName: `ساعة ذكية فيت ${i} بحزام جلد طبيعي`,
          variantName: "حزام جلد طبيعي",
          sku: `WCH-FIT3-LTH-${i}`,
          units: 3,
          revenueIqd: 1_980_000,
        })),
      },
    })
  );
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/orders/reports`);
  await page.getByText(`WCH-FIT3-LTH-4`).waitFor({ timeout: 15000 });
  const reportsPast = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  assert.ok(reportsPast <= 1, `reports: ${reportsPast}px past a phone's width`);

  console.log(
    JSON.stringify({ suite: "merchant-scoped-path", status: "passed", screens: SCREENS.length })
  );
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
