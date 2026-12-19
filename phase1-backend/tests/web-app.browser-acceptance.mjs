/**
 * ت-7 (first slice) — the market and every store can be added to a phone's home screen as an app.
 *
 *   · /market links a web app manifest: «Codiq ماركت», opens at /market and stays there,
 *     standalone, with the platform's mark as its icon. Chromium reports no installability error.
 *   · /store/:slug links ITS OWN manifest, built from the store: its name, its accent as the
 *     theme colour, opens at /store/:slug. A merchant's app carries nothing of Codiq's: the icon
 *     is the store's logo when it has one, and always the store's first letter on its own colour.
 *   · The landing and the dashboards link no manifest: they are not shopper apps.
 *
 * Push notifications are the second slice: they need keys and a decision on what to send.
 * Needs `pnpm build` first and a migrated test database.
 */
import assert from "node:assert/strict";
import { chromium, devices } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";
import { merchantWithListedStore } from "./helpers/market-store.mjs";

const runId = `pwa${Date.now().toString(36)}`;
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");
const { web, base } = startWebServer({ port: 3311, dbUrl });
const storeIds = [];
let browser;

/** What Chromium itself says stands between this page and «Install app». */
async function installabilityErrors(page) {
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors: errors } = await cdp.send("Page.getInstallabilityErrors");
  // A test browser profile is incognito by construction; that is not the page's fault.
  return errors.map((error) => error.errorId).filter((id) => id !== "in-incognito");
}

async function manifestOf(page) {
  const href = await page.locator('link[rel="manifest"]').getAttribute("href", { timeout: 10_000 });
  const response = await fetch(new URL(href, base));
  assert.equal(response.status, 200, `${href} answers`);
  assert.match(response.headers.get("content-type") ?? "", /manifest\+json|application\/json/);
  return { href, manifest: await response.json() };
}

try {
  await waitUntilUp(`${base}/api/health`);
  const { store } = await merchantWithListedStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+96477${String(Date.now()).slice(-7)}3`,
    password: "PwaStore123!Strong",
  });
  storeIds.push(store.id);
  await prisma.store.update({ where: { id: store.id }, data: { themeAccent: "#0f766e" } });

  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );
  const context = await browser.newContext({ ...devices["Pixel 5"] });
  const page = await context.newPage();

  // ── the market ─────────────────────────────────────────────────────────────
  await page.goto(`${base}/market`);
  await page.getByTestId("market-home").waitFor();
  const market = await manifestOf(page);
  assert.equal(market.manifest.name, "Codiq ماركت");
  assert.equal(market.manifest.start_url, "/market");
  assert.equal(market.manifest.scope, "/market");
  assert.equal(market.manifest.display, "standalone");
  assert.equal(market.manifest.dir, "rtl");
  assert.deepEqual(await installabilityErrors(page), [], "the market can be installed");

  // ── a store ────────────────────────────────────────────────────────────────
  await page.goto(`${base}/store/${store.slug}`);
  await page.locator("main").first().waitFor();
  const shop = await manifestOf(page);
  assert.equal(shop.href, `/api/store/${store.slug}/manifest.webmanifest`);
  assert.equal(shop.manifest.name, store.name, "the store's app is named after the store");
  assert.equal(shop.manifest.start_url, `/store/${store.slug}`);
  assert.equal(shop.manifest.scope, `/store/${store.slug}`);
  assert.equal(shop.manifest.theme_color, "#0f766e", "in the store's own colour");
  assert.ok(!JSON.stringify(shop.manifest).includes("Codiq"), "nothing of the platform's in it");
  const icon = await fetch(new URL(shop.manifest.icons.at(-1).src, base));
  assert.equal(icon.headers.get("content-type"), "image/svg+xml; charset=utf-8");
  const svg = await icon.text();
  assert.ok(svg.includes(store.name.trim()[0]), "the icon carries the store's first letter");
  assert.ok(svg.includes("#0f766e"), "on the store's colour");
  assert.deepEqual(await installabilityErrors(page), [], "the store can be installed");

  // ── not an app ─────────────────────────────────────────────────────────────
  await page.goto(`${base}/`);
  await page.locator("h1").first().waitFor();
  assert.equal(await page.locator('link[rel="manifest"]').count(), 0, "the landing is no app");

  console.log(JSON.stringify({ suite: "web-app", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  for (const id of storeIds) await prisma.store.delete({ where: { id } }).catch(() => undefined);
  await prisma.$disconnect();
}
