/**
 * Video tips #31 and #30 — the platform on a slow phone on a slow network, with its web vitals.
 *
 * Desktop CI on a loopback socket hides the wait a shopper in Basra lives with. This run gives
 * Chromium a phone's screen, slow 3G (400 ms round trip, 400 kbit/s each way) and a CPU four
 * times slower, then opens three public pages cold and reads, from the browser's own
 * PerformanceObserver entries:
 *
 *   fcpMs   first contentful paint: the first frame with words on it. Until index.html carried
 *           a placeholder, nothing could paint before the JavaScript had downloaded and run;
 *           `/market` then stayed white for ~8 s more, because React mounted and waited for
 *           the route's code with `fallback={null}`.
 *   lcpMs   largest contentful paint;
 *   cls     layout shift that no input caused.
 *
 * Each page's limits live in web-vitals-budget.json and may only fall: raising one is a reviewed
 * edit. The skeleton's words are in the system font on purpose: text in Rubik or Inter starts both
 * web-font downloads, which on this link made the market 1.5 s later (see skeleton.tsx).
 * Each page also has to hand the placeholder over: once the page is up it is gone.
 *
 * Needs `pnpm build` first and a migrated test database.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const budget = JSON.parse(readFileSync(join(here, "web-vitals-budget.json"), "utf8"));
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
const { web, base } = startWebServer({ port: 3401, dbUrl });

/** Installed before any page script: collects LCP and CLS as the browser reports them. */
const OBSERVE = `
  window.__vitals = { lcp: 0, cls: 0 };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) window.__vitals.lcp = entry.startTime;
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      if (!entry.hadRecentInput) window.__vitals.cls += entry.value;
  }).observe({ type: "layout-shift", buffered: true });
`;

/**
 * The stand-in font until ours arrives is the machine's own. CI's is DejaVu Sans, the widest, and
 * there the market's name wrapped and pushed the page down (ق-384): every machine measures with it,
 * for the words and for the headings.
 */
const WIDE_FALLBACK = `
  new MutationObserver((_, seen) => {
    if (!document.documentElement) return;
    const { style } = document.documentElement;
    style.setProperty("--font-sans", '"Vazirmatn", "DejaVu Sans"');
    style.setProperty("--font-display", '"Beiruti", "DejaVu Sans"');
    seen.disconnect();
  }).observe(document, { childList: true });
`;

/** What says the page is up, so the measurement waits for real content. */
const PAGES = [
  ["/", "h1"],
  ["/market", "[data-testid=market-home]"],
  ["/legal/terms", "main h1"],
];

let browser;
const measured = {};
try {
  await waitUntilUp(`${base}/api/health`);
  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );
  for (const [path, ready] of PAGES) {
    const context = await browser.newContext({ ...devices["Pixel 5"] });
    const page = await context.newPage();
    await page.addInitScript(OBSERVE);
    await page.addInitScript(WIDE_FALLBACK);
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 400,
      downloadThroughput: (400 * 1024) / 8,
      uploadThroughput: (400 * 1024) / 8,
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

    await page.goto(`${base}${path}`, { waitUntil: "commit", timeout: 120_000 });
    await page.locator(ready).first().waitFor({ timeout: 120_000 });
    // LCP settles and late shifts land: the observers keep reporting for a moment after.
    await page.waitForTimeout(3_000);
    const vitals = await page.evaluate(() => ({
      fcpMs: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? Infinity,
      lcpMs: window.__vitals.lcp,
      cls: window.__vitals.cls,
      placeholderLeft: document.querySelectorAll("[data-boot-placeholder]").length,
    }));
    measured[path] = {
      fcpMs: Math.round(vitals.fcpMs),
      lcpMs: Math.round(vitals.lcpMs),
      cls: Number(vitals.cls.toFixed(4)),
    };
    assert.equal(vitals.placeholderLeft, 0, `${path}: the index.html placeholder hands over`);
    await context.close();
  }

  // The landing's hero must not move when its web font arrives late: on slow 3G that swap lands
  // seconds after first paint, and in CI it pushed / past the CLS budget (its h1 is three
  // short lines on a phone, whatever the font). Measured directly, with the widest stand-in font:
  // where the lede under the heading stands with the web font blocked, and where it stands once
  // the font has loaded.
  const ledeTop = async (blockFonts) => {
    const context = await browser.newContext({ ...devices["Pixel 5"] });
    if (blockFonts) await context.route(/\.woff2$/, (r) => r.abort());
    const page = await context.newPage();
    await page.addInitScript(WIDE_FALLBACK);
    await page.goto(`${base}/`);
    await page.locator("h1").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1_500); // the hero's reveal animation settles
    // The heading sits in its reveal wrapper; the wrapper after it holds the lede.
    const top = await page.evaluate(
      () =>
        document.querySelector("h1").parentElement.nextElementSibling.getBoundingClientRect().top
    );
    await context.close();
    return Math.round(top);
  };
  const [fallbackTop, webFontTop] = [await ledeTop(true), await ledeTop(false)];
  assert.equal(webFontTop, fallbackTop, "/: the hero keeps its place when the web font arrives");

  console.log(JSON.stringify({ suite: "slow-network", measured }));
  for (const [path, numbers] of Object.entries(measured)) {
    for (const [metric, limit] of Object.entries(budget.pages[path])) {
      assert.ok(
        numbers[metric] <= limit,
        `${path}: ${metric} ${numbers[metric]} is over the slow-3G budget ${limit} ` +
          `(web-vitals-budget.json) — measured ${JSON.stringify(numbers)}`
      );
    }
  }
  console.log(JSON.stringify({ suite: "slow-network", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
}
