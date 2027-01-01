/**
 * المرحلة 21-هـ — no page scrolls sideways at a phone (360, 390), a tablet (768) or a desktop
 * (1440). Every owner screen, every merchant screen of one store with orders, the market's public
 * pages and a store's own load at each width; the page's width must not exceed the window's. A
 * failure names the page, the width and the element that sticks out furthest. And none of them
 * writes a number in other digits than 123, in a text, a box or a name read aloud (ق-567).
 */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { storeOrderMaker } from "./helpers/merchant-sign-in.mjs";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";
import { merchantWithStore, registerOwner, signInPage } from "./helpers/browser-session.mjs";

const port = 3301;
const base = `http://127.0.0.1:${port}`;
const runId = `rsp${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");
const { OWNER_PATHS, MERCHANT_SECTIONS, MARKET_PATHS } = await import("./helpers/screen-paths.mjs");

const WIDTHS = [360, 390, 768, 1440];
/** RESPONSIVE_ONLY=<text> sweeps the paths that contain it alone, to look at one page. */
const only = process.env.RESPONSIVE_ONLY ?? "";
const { web } = startWebServer({ port, dbUrl, env: { CODIQ_ALLOW_OWNER_REGISTRATION: "true" } });
const storeIds = [];
let browser;

/** How far the page sticks out sideways, and the element that sticks out furthest. */
function measure() {
  const over = document.documentElement.scrollWidth - window.innerWidth;
  if (over <= 0) return { over, culprit: "" };
  let worst = null;
  for (const element of document.body.querySelectorAll("*")) {
    // A drawer parked off screen is fixed, and does not widen the page.
    if (element.closest("[class*='fixed']")) continue;
    const box = element.getBoundingClientRect();
    const out = Math.max(box.right - window.innerWidth, -box.left);
    if (box.width > 0 && (!worst || out > worst.out)) worst = { element, out };
  }
  const el = worst?.element;
  const label = el ? `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)}` : "";
  return { over, culprit: `${label} «${(el?.textContent ?? "").trim().slice(0, 40)}»` };
}

/** The texts of the page that hold a number written ١٢٣. */
function otherDigits() {
  const boxes = [...document.querySelectorAll("input, textarea")].map((box) => box.value);
  const names = ["placeholder", "aria-label", "title", "alt"].flatMap((name) =>
    [...document.querySelectorAll(`[${name}]`)].map((element) => element.getAttribute(name))
  );
  const lines = [document.title, ...document.body.innerText.split("\n"), ...boxes, ...names];
  return [...new Set(lines.filter((line) => /[٠-٩۰-۹]/.test(line)))].slice(0, 5);
}

/** Each page loads once and is measured at every width (the layout reflows on resize). */
async function sweep(page, paths, found) {
  for (const path of paths.filter((each) => each.includes(only))) {
    await page.setViewportSize({ width: WIDTHS[0], height: 900 });
    await page.goto(`${base}${path}`);
    await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
    for (const text of await page.evaluate(otherDigits)) found.push(`${path}: digits «${text}»`);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(100);
      const { over, culprit } = await page.evaluate(measure);
      if (over > 0) found.push(`${width}px ${path}: +${over}px — ${culprit}`);
    }
  }
}

try {
  await waitUntilUp(`${base}/api/health`);
  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );
  const found = [];

  const ownerEmail = `${runId}-owner@codiq.test`;
  const ownerPassword = "OwnerResponsive123!Strong";
  await registerOwner(base, ownerEmail, ownerPassword);
  const owner = await signInPage(browser, base, {
    path: "/platform/login",
    email: ownerEmail,
    password: ownerPassword,
    landing: /dashboard/,
  });
  await sweep(owner, ["/platform/dashboard", ...OWNER_PATHS], found);

  const { email, password, store } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `0771${digits}`,
  });
  storeIds.push(store.id);
  // Orders fill the home's lists and table, which an empty store never draws (ق-380).
  const makeOrder = storeOrderMaker(prisma, store.id, `SF-${Date.now()}-RSP`);
  const orders = [];
  for (const status of ["new", "completed"]) {
    const order = await makeOrder({
      status,
      totalIqd: 1_294_000,
      customerName: "عبدالرحمن التميمي",
      paymentMethodCode: "zaincash",
      paymentStatus: "awaiting_transfer",
    });
    orders.push(`orders/${order.id}`);
  }
  const merchant = await signInPage(browser, base, {
    path: "/merchant/login",
    email,
    password,
    landing: /dashboard/,
  });
  const inStore = (section) => `/merchant/stores/${store.slug}/dashboard/${section}`;
  await sweep(merchant, ["", ...orders, ...MERCHANT_SECTIONS].map(inStore), found);

  const shopper = await browser.newPage();
  const marketPaths = MARKET_PATHS.map((path) => path.replace(":slug", store.slug));
  await sweep(shopper, marketPaths, found);

  // The store's own pages, the cart with a line in it (an empty one has nothing to be wide).
  const shop = `/store/${store.slug}`;
  const data = { storeId: store.id, sku: runId, name: "غلاية كهربائية 1.7 لتر" };
  const product = await prisma.product.create({
    data: { ...data, priceIqd: 1_250_000, stockQuantity: 50 },
  });
  await shopper.goto(`${base}${shop}`);
  const added = await shopper.request.post(`${base}/api${shop}/cart/items`, {
    data: { productId: product.id, quantity: 12 },
    headers: { origin: base },
  });
  assert.equal(added.status(), 200, await added.text());
  const shopPages = ["", "/products", `/products/${product.id}`, "/cart", "/checkout", "/track"];
  await sweep(
    shopper,
    shopPages.map((path) => `${shop}${path}`),
    found
  );

  assert.deepEqual(
    found,
    [],
    `pages wider than the window, or in other digits:\n${found.join("\n")}`
  );
  console.log(JSON.stringify({ suite: "responsive", status: "passed", widths: WIDTHS }));
} finally {
  await browser?.close();
  await killTree(web);
  for (const id of storeIds) await prisma.store.delete({ where: { id } }).catch(() => undefined);
  await prisma.$disconnect();
}
