/**
 * The storefront catalog follows its own address bar — and only its latest one.
 *
 * Two defects, one page:
 *
 *  1. SEARCH AND SORT DID NOTHING ON THE PAGE ITSELF. The filters were read
 *     from `window.location.search` in a memo keyed on wouter's `location`,
 *     which is the PATH only. Searching from `/products` to `/products?q=…`
 *     changed the address bar and left the path — and so the products — exactly
 *     as they were. Only a fresh page load applied a filter.
 *
 *  2. A SLOW ANSWER COULD OVERWRITE A NEWER ONE. Each filter change fires its
 *     own request, and they do not return in order: search «alpha», then
 *     «beta», let «alpha» be the slow one, and its rows painted last — alpha's
 *     products under beta's search box.
 *
 * Both are driven here through the real search box, with the first request held
 * back on purpose so the order of the answers is not left to chance.
 *
 * Also a scheduled sale on the card and the product page (ideas study ك-4), and the phone's
 * tab bar (م-6).
 *
 * Run: pnpm catalog:browser
 */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";
import { chromium } from "playwright";

const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const databaseUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = databaseUrl;
process.env.CODIQ_POSTGRES_URL = databaseUrl;

const { prisma } = await import("../src/db/prisma.ts");
const { createStoreFoundation } = await import("../src/services/store-bootstrap.service.ts");

const runId = `catalog-${Date.now().toString(36)}`;
const port = 3241;
const { web, base } = startWebServer({ port, dbUrl: databaseUrl });
const executablePath = process.env.CODIQ_CHROMIUM_PATH || undefined;

const summary = {};
let browser;
try {
  const merchant = await prisma.merchant.create({
    data: {
      email: `${runId}@codiq.test`,
      passwordHash: "unused",
      businessName: "متجر الكتالوج",
      approvalStatus: "approved",
    },
  });
  const store = await createStoreFoundation({
    merchantId: merchant.id,
    name: "متجر الكتالوج",
    slug: runId,
    defaultSubdomain: runId,
  });
  for (const [index, name] of ["Alpha Lamp", "Alpha Chair", "Beta Table", "Beta Shelf"].entries()) {
    await prisma.product.create({
      data: {
        storeId: store.id,
        sku: `${runId}-${index}`,
        name,
        priceIqd: 1000,
        stockQuantity: 5,
        isActive: true,
      },
    });
  }
  await waitUntilUp(`${base}/api/health`);
  browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });
  const page = await browser.newPage();
  const cardNames = async () =>
    (await page.getByTestId("product-card").allInnerTexts())
      .map((text) => (/(Alpha|Beta) \w+/.exec(text) ?? [""])[0])
      .sort();
  const settle = (expected) =>
    page.waitForFunction(
      (count) => document.querySelectorAll('[data-testid="product-card"]').length === count,
      expected,
      { timeout: 15000 }
    );

  await page.goto(`${base}/store/${store.slug}/products`);
  await settle(4);

  // 1. A search typed on the page filters the page.
  await page.fill("#catalog-search", "beta");
  await page.press("#catalog-search", "Enter");
  await page.waitForURL(/\?q=beta/);
  await settle(2);
  assert.deepEqual(
    await cardNames(),
    ["Beta Shelf", "Beta Table"],
    "a search typed on the catalog page filters it — not only after a reload"
  );

  // 2. The older, slower answer does not win.
  await page.route(/\/api\/store\/[^/]+\/products\?.*q=alpha/i, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.continue();
  });
  await page.fill("#catalog-search", "alpha");
  await page.press("#catalog-search", "Enter");
  await page.waitForTimeout(200);
  await page.fill("#catalog-search", "beta");
  await page.press("#catalog-search", "Enter");
  await page.waitForTimeout(3500); // past the held-back «alpha» answer
  assert.match(page.url(), /\?q=beta/);
  assert.deepEqual(
    await cardNames(),
    ["Beta Shelf", "Beta Table"],
    "the slow «alpha» answer must not paint over the newer «beta» search"
  );
  summary.catalog = { searchFilters: true, staleAnswerDropped: true };

  // 3. Ideas study ك-4 — a running scheduled sale: the card crosses out the list price with
  // its percentage, and the product page counts down to the sale's end.
  const lamp = await prisma.product.findFirstOrThrow({
    where: { storeId: store.id, name: "Alpha Lamp" },
  });
  await prisma.product.update({
    where: { id: lamp.id },
    data: {
      salePercent: 20,
      saleStartsAt: new Date(Date.now() - 60_000),
      saleEndsAt: new Date(Date.now() + 2 * 86_400_000 + 3.5 * 3_600_000),
    },
  });
  await page.goto(`${base}/store/${store.slug}/products?q=lamp`);
  const lampCard = page.getByTestId("product-card").filter({ hasText: "Alpha Lamp" });
  assert.equal(await lampCard.getByTestId("product-discount-badge").innerText(), "-20%");
  assert.match(await lampCard.getByTestId("product-before-price").innerText(), /١٬٠٠٠/);
  await page.goto(`${base}/store/${store.slug}/products/${lamp.id}`);
  assert.match(await page.getByTestId("product-price").innerText(), /٨٠٠/);
  const countdown = await page.getByTestId("product-sale-countdown").innerText();
  assert.match(countdown, /ينتهي العرض خلال ٢ يوم ٣ ساعة/, countdown);
  summary.scheduledSale = { cardBadge: "-20%", countdown };

  // 4. Ideas study م-6 — on a phone the shop has a tab bar; it marks where the shopper is,
  // counts the cart, never covers the footer's last line, and is gone on a wide screen.
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await phone.goto(`${base}/store/${store.slug}/products`);
  const bar = phone.getByTestId("storefront-bottom-nav");
  await bar.waitFor();
  assert.equal(await phone.getByTestId("bottom-nav-products").getAttribute("aria-current"), "page");
  assert.equal(await phone.getByTestId("bottom-nav-home").getAttribute("aria-current"), null);
  await phone.getByTestId("product-card").filter({ hasText: "Alpha Lamp" }).click();
  await phone.getByRole("button", { name: "أضف إلى السلة" }).click();
  await phone.getByTestId("bottom-nav-cart").filter({ hasText: "1" }).waitFor();
  await phone.getByTestId("bottom-nav-account").click();
  await phone.waitForURL((url) => url.pathname === `/store/${store.slug}/account/login`);
  assert.equal(await phone.getByTestId("bottom-nav-account").getAttribute("aria-current"), "page");
  await phone.getByTestId("bottom-nav-home").click();
  await phone.waitForURL((url) => url.pathname === `/store/${store.slug}`);
  await phone.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const footerBottom = await phone.evaluate(() => {
    const footer = document.querySelector("footer");
    return footer ? footer.getBoundingClientRect().bottom : 0;
  });
  const barTop = (await bar.boundingBox()).y;
  assert.ok(footerBottom > 0 && footerBottom <= barTop + 1, "the tab bar covers the footer");
  const artifactsDir = process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/home/ubuntu/webdev-static-assets";
  await mkdir(artifactsDir, { recursive: true });
  await phone.screenshot({ path: path.join(artifactsDir, "storefront-bottom-nav.png") });
  await phone.setViewportSize({ width: 1280, height: 900 });
  assert.equal(await bar.isVisible(), false, "the tab bar is for phones only");
  summary.bottomNav = { tabs: 4, cartCount: 1, footerClear: true, wideHidden: true };

  console.log(JSON.stringify({ suite: "storefront-catalog", status: "passed", summary }, null, 2));
} finally {
  await browser?.close();
  web.kill("SIGTERM");
  await prisma.$disconnect();
}
