/**
 * Platform review 3, the client leftovers (2026-12-05) — each seen failing in a real browser first.
 *
 *   1. Market lists: a «عرض المزيد» that failed said nothing; the button just came back. It now
 *      says why, offers «أعد المحاولة», and a retry that works clears the message (owner's call).
 *   2. Market stores: two quick taps on «عرض المزيد» showed the next page of stores twice (the
 *      stores list had its own copy of the paging hook, without the guard the others got).
 *   3. ق-372: a lost link met «404 Page Not Found … Go Home» — the platform's one English page.
 *      It now speaks Arabic from the catalogue, and its way home is a real link.
 *
 * The market's answers are faked at the network: the suite is about what the screen does with a
 * failed page, not about how a page is made.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";

const port = 3298;
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
const { web, base } = startWebServer({ port, dbUrl });
let browser;

/** A market product card, as the list endpoint returns one. */
const card = (index) => ({
  id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
  name: `منتج المراجعة ${index}`,
  store: { slug: "review-store", name: "متجر المراجعة", verified: false },
  imageUrl: null,
  priceIqd: 10000,
  maxPriceIqd: 10000,
  compareAtPriceIqd: null,
  discountPercent: 0,
  rating: null,
  ratingCount: 0,
  productScore: null,
  sold30d: 0,
  isAvailable: true,
  sellsFast: false,
  hasOptions: false,
  isPreorder: false,
  condition: "new",
  tags: [],
  matchPercent: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  deal: null,
});

/** A market store card, as the stores endpoint returns one. */
const storeCard = (index) => ({
  slug: `review-store-${index}`,
  name: `متجر المراجعة ${index}`,
  businessType: null,
  logoUrl: null,
  coverUrl: null,
  governorate: null,
  district: null,
  location: null,
  pickupEnabled: false,
  marks: [],
  badges: [],
  score: null,
  tier: null,
  rating: null,
  ratingCount: 0,
  medianResponseMinutes: null,
  views30d: 0,
  productCount: 1,
  completedOrders30d: 0,
  distanceKm: null,
});

try {
  await waitUntilUp(`${base}/api/health`);
  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );
  const page = await (
    await browser.newContext({ viewport: { width: 420, height: 900 } })
  ).newPage();

  // ── 1. a failed «عرض المزيد» says so, and retrying clears it ───────────────────────────
  let secondPageWorks = false;
  await page.route("**/api/market/products?**", (route) => {
    const next = new URL(route.request().url()).searchParams.has("cursor");
    if (next && !secondPageWorks) return route.abort("connectionreset");
    const products = next ? [card(3)] : [card(1), card(2)];
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ products, nextCursor: next ? null : "page-2" }),
    });
  });
  await page.goto(`${base}/market/search?q=${encodeURIComponent("مراجعة")}`);
  const more = page.getByTestId("market-search-results-more");
  await more.waitFor();
  await more.click();
  const notice = page.getByRole("alert").filter({ hasText: "تعذّر تحميل المزيد" });
  await notice.waitFor({ timeout: 5000 });
  assert.match(await more.innerText(), /أعد المحاولة/, "1: the button offers a retry");
  assert.equal(await page.getByText("منتج المراجعة 1").count(), 1, "1: the list he had stays");

  secondPageWorks = true;
  await more.click();
  await page.getByText("منتج المراجعة 3").waitFor();
  assert.equal(await notice.count(), 0, "1: a retry that worked clears the message");

  // ── 2. two quick taps on the stores' «عرض المزيد» add the next page once ─────────────────
  await page.route("**/api/market/stores?**", async (route) => {
    const next = new URL(route.request().url()).searchParams.has("cursor");
    if (next) await new Promise((resolve) => setTimeout(resolve, 400));
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        stores: next ? [storeCard(3)] : [storeCard(1), storeCard(2)],
        nextCursor: next ? null : "page-2",
        sort: "recommended",
      }),
    });
  });
  await page.goto(`${base}/market/stores`);
  const storesMore = page.getByTestId("market-stores-more");
  await storesMore.waitFor();
  await storesMore.evaluate((button) => {
    button.click();
    button.click();
  });
  await page.getByTestId("market-store-row-review-store-3").first().waitFor();
  await new Promise((resolve) => setTimeout(resolve, 900));
  assert.equal(
    await page.getByTestId("market-store-row-review-store-3").count(),
    1,
    "2: the next page of stores is there once"
  );

  await page.goto(`${base}/no-such-page-${Date.now().toString(36)}`);
  const lost = page.getByTestId("not-found");
  await lost.waitFor({ timeout: 15_000 });
  assert.equal(
    await lost.locator("h1").innerText(),
    "الصفحة غير موجودة",
    "3: the 404 speaks Arabic"
  );
  assert.doesNotMatch(await lost.innerText(), /[A-Za-z]{3,}/, "3: and no English is left on it");
  assert.equal(await lost.getByRole("link").getAttribute("href"), "/", "3: home is a real link");

  console.log(JSON.stringify({ suite: "client-review-3", status: "passed" }));
} finally {
  await browser?.close();
  killTree(web);
}
