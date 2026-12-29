/**
 * ق-539 — the ad pixels, in the browser.
 *
 *   1. A merchant on a plan that opens one half turns Meta and TikTok on. Snap and Google are on the same
 *      screen, greyed under the line that names them, and saving says nothing about them.
 *   2. A shopper goes from that store to another without a page load of his own: the second page
 *      holds the second store's pixel alone, and nothing of his visit there is told to the first.
 *   3. From a store with pixels to one without: nothing is loaded and nothing is told.
 *   4. ق-569: a product's page, and adding it, are told with the number the store's product file
 *      gives it. The file's link is not on the screen until the platform opens it; then one press
 *      makes it, and it is copied whole.
 *
 * Run: pnpm store-pixels:browser
 */
import assert from "node:assert/strict";
import { handsOn, merchantOnPhone } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { noDaysLeft } from "./helpers/plan-change.js";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `pxl${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3403, dbUrl });
const [FIRST, SECOND] = ["1111111111111", "2222222222222"];

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId });
  const { store, page } = opened;
  browser = opened.browser;

  // ── 1. the plan that opens one half ────────────────────────────────────────
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  const limits = { max_stores: 5, social_pixels: 1, integrations: 0 };
  const half = await prisma.plan.create({
    data: {
      ...{ code: runId, name: "نصف البكسل", isListed: false },
      versions: { create: { version: 1, monthlyPriceIqd: 0, commissionBps: 0, limits } },
    },
    include: { versions: true },
  });
  await prisma.merchantSubscription.updateMany({
    where: { merchantId, status: "active" },
    data: { planId: half.id, planVersionId: half.versions[0].id },
  });
  await noDaysLeft(prisma, merchantId);
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/settings/integrations`);
  await page.getByTestId("plan-gate-integrations").waitFor();
  assert.equal(await page.getByTestId("plan-gate-social_pixels").count(), 0);
  assert.equal(await page.getByTestId("pixel-snap-input").isDisabled(), true);
  assert.equal(await page.getByTestId("pixel-ga4-input").isDisabled(), true);
  await page.getByTestId("pixel-meta-input").fill(FIRST);
  await page.getByTestId("pixels-enabled-toggle").check();
  await handsOn(page).shot("pixels-half");
  await page.getByTestId("pixels-save").click();
  await page.getByTestId("integrations-notice").waitFor();
  const kept = await prisma.storeMarketingSettings.findUniqueOrThrow({
    where: { storeId: store.id },
  });
  assert.deepEqual([kept.metaPixelId, kept.isEnabled], [FIRST, true]);

  // ── 4. the product file's link ─────────────────────────────────────────────
  assert.equal(await page.getByTestId("ads-catalog").count(), 0, "not opened yet: not shown");
  await prisma.capability.update({
    where: { code: "marketing.ads_catalog" },
    data: { state: "available" },
  });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.reload();
  await page.getByTestId("ads-catalog-make").click();
  const link = await page.getByTestId("ads-catalog-link").textContent();
  await page.getByTestId("ads-catalog-copy").click();
  await page.waitForFunction(
    (whole) => navigator.clipboard.readText().then((copied) => copied === whole),
    link
  );
  await handsOn(page).shot("ads-catalog-link");
  const product = await prisma.product.create({
    data: { storeId: store.id, sku: runId, name: "كوب خزف", priceIqd: 9000, stockQuantity: 9 },
  });
  await prisma.productImage.create({
    data: {
      ...{ storeId: store.id, productId: product.id, objectKey: runId },
      ...{ contentType: "image/webp", byteSize: 1 },
    },
  });
  const file = await (await fetch(link)).text();
  assert.ok(file.includes(`"${product.id}","${product.id}","كوب خزف"`), file);

  // ── 2, 3. from store to store ──────────────────────────────────────────────
  const neighbour = async (tag, metaPixelId) => {
    const slug = `${runId}-${tag}`;
    const made = await prisma.store.create({
      data: { merchantId, name: `متجر ${tag}`, slug, defaultSubdomain: slug },
    });
    if (metaPixelId)
      await prisma.storeMarketingSettings.create({
        data: { storeId: made.id, metaPixelId, isEnabled: true },
      });
    return slug;
  };
  const withPixel = await neighbour("b", SECOND);
  const without = await neighbour("c", null);
  const shopper = await (await browser.newContext()).newPage();
  // Nothing leaves the machine: Meta's own script answers empty, so its calls stay in the queue.
  await shopper.route(/facebook\.net/, (route) =>
    route.fulfill({ contentType: "text/javascript", body: "" })
  );
  const toldMeta = () =>
    shopper.evaluate(() => (window.fbq?.queue ?? []).map((call) => call.slice(0, 2)));
  /** As a link inside the page moves it: no page load of the shopper's own. */
  const moveTo = (slug) =>
    shopper.evaluate((to) => window.history.pushState({}, "", to), `/store/${slug}`);
  const accept = async () => {
    await shopper.getByTestId("cookie-consent-accept").click();
    await shopper.waitForFunction(() => (window.fbq?.queue ?? []).length >= 2);
  };

  await shopper.goto(`${base}/store/${runId}`);
  await accept();
  assert.deepEqual(await toldMeta(), [
    ["init", FIRST],
    ["track", "PageView"],
  ]);
  await shopper.goto(`${base}/store/${runId}/products/${product.id}`);
  await shopper.getByRole("button", { name: "أضف إلى السلة" }).first().click();
  await shopper.waitForFunction(() => (window.fbq?.queue ?? []).length >= 4);
  const about = { value: 9000, currency: "IQD", content_type: "product" };
  assert.deepEqual(
    await shopper.evaluate(() => window.fbq.queue.map((call) => call.slice(1)).slice(2)),
    [
      ["ViewContent", { ...about, content_ids: [product.id] }],
      ["AddToCart", { ...about, content_ids: [product.id] }],
    ]
  );
  await moveTo(withPixel);
  await shopper.getByText("متجر b").first().waitFor();
  await accept();
  assert.deepEqual(
    await toldMeta(),
    [
      ["init", SECOND],
      ["track", "PageView"],
    ],
    "the second store's page tells the second store's pixel, and no other"
  );

  await moveTo(without);
  await shopper.getByText("متجر c").first().waitFor();
  await shopper.waitForFunction(() => window.fbq === undefined);
  assert.equal(await shopper.locator('script[src*="facebook"]').count(), 0);

  // From one without to one with: no page load is needed, and none of the first visit is told.
  await moveTo(withPixel);
  await shopper.getByText("متجر b").first().waitFor();
  await shopper.waitForFunction(() => (window.fbq?.queue ?? []).length >= 2);
  assert.deepEqual(await toldMeta(), [
    ["init", SECOND],
    ["track", "PageView"],
  ]);
  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "store-pixels-browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
