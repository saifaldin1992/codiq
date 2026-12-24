/**
 * G-03 in a real browser — the connection is cut on every screen of the owner, of one store's
 * merchant, of the market, of a store and of the public pages. Each must say so in Arabic, stop
 * waiting, and offer «أعد المحاولة»; when the connection is back, that button brings the page.
 * The screens come from the client's own registries, so a new one joins without being listed.
 *
 * G-01: a page whose code does not arrive says so in its place, and arrives on the next press.
 * G-20: so does one screen of a dashboard, with the menu still around it.
 * G-09: a new page opens at its top, and Back returns to where the person was.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import {
  merchantWithStore,
  phoneBrowser,
  registerOwner,
  signInPage,
} from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { MARKET_PATHS, MERCHANT_SECTIONS, OWNER_PATHS } from "./helpers/screen-paths.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `offline${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
/** Pages open at once: one waits on its own requests, so they take turns on the processor. */
const TABS = 6;
/** Longer than the market's three tries for its shopper; far shorter than a read's time. */
const SETTLES_MS = 9_000;
/** OFFLINE_ONLY=<text> sweeps the paths that contain it alone; «steps» runs the last three. */
const only = process.env.OFFLINE_ONLY ?? "";

const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({
  port: 3361,
  dbUrl,
  env: { CODIQ_ALLOW_OWNER_REGISTRATION: "true" },
});
const found = [];
let browser;
let storeId;

/** What a person sees wrong on the page now, or null. Runs in the page. */
function wrongNow() {
  const seen = (element) => element.checkVisibility({ visibilityProperty: true });
  const text = document.body.innerText;
  const english =
    /Failed to|NetworkError|Load failed|TypeError|undefined|\b(?!CODIQ)[A-Z]{3,}_[A-Z_]{3,}/;
  if (english.test(text)) return `English: ${text.match(english)[0]}`;
  const spinning = [...document.querySelectorAll(".animate-spin, [aria-busy=true]")].find(seen);
  if (spinning) return `still loading: ${spinning.outerHTML.slice(0, 160)}`;
  const waiting = text.match(/جار[ٍي] [^\n]*/);
  return waiting && `still loading: ${waiting[0]}`;
}
/** Null once `check` answers null, or its last answer when the time is over. */
async function settles(page, check) {
  const until = Date.now() + SETTLES_MS;
  for (;;) {
    const wrong = await page.evaluate(check);
    if (!wrong || Date.now() > until) return wrong || null;
    await page.waitForTimeout(150);
  }
}
/** What the page can do without, or says for itself; anything else unread needs the bar. */
const QUIET = [
  "/api/public/",
  "/api/platform/security/account",
  "/api/merchant/session",
  "/api/merchant/subscription",
  "/api/merchant/team/stores",
  "/attention",
  "/services",
  "/notices",
  "/onboarding",
];
const noBar = () => !document.querySelector("[data-testid=connection-bar]");

/** One page with the connection cut, then restored. */
async function visit(page, path) {
  const reads = new Set();
  const cut = (route) => {
    const url = new URL(route.request().url()).pathname;
    if (route.request().method() === "GET" && !QUIET.some((quiet) => url.includes(quiet)))
      reads.add(url);
    return route.abort("internetdisconnected");
  };
  const say = (what) => found.push(`${path}: ${what}`);
  await page.route("**/api/**", cut);
  await page.goto(`${base}${path}`);
  await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => undefined);
  const stuck = await settles(page, wrongNow);
  if (stuck) say(`cut — ${stuck}`);
  if (reads.size && (await settles(page, noBar)))
    say(`cut — nothing offers to try again (${[...reads]})`);
  await page.unroute("**/api/**", cut);
  if (await page.evaluate(noBar)) return;
  await page.getByTestId("connection-retry").click();
  await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => undefined);
  const after = await settles(page, wrongNow);
  if (after) say(`back — ${after}`);
  if (!(await page.evaluate(noBar))) say("back — the bar is still there");
}

/** Every path, over TABS pages of one signed-in browser. */
async function sweep(context, paths) {
  const queue = paths.filter((path) => path.includes(only));
  const work = async () => {
    const page = await context.newPage();
    while (queue.length) await visit(page, queue.shift());
    await page.close();
  };
  await Promise.all(Array.from({ length: TABS }, work));
}

/** G-01: the code of «/merchant/login» is cut off while the landing page is open. */
async function codeNotArrived() {
  const page = await (await browser.newContext({ serviceWorkers: "block" })).newPage();
  let loads = 0;
  page.on("load", () => (loads += 1));
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  const go = (path) => page.evaluate((to) => window.history.pushState(null, "", to), path);
  const missing = page.getByTestId("page-not-arrived");

  // the connection dropped: said in the page's place, and no reload into the browser's own error
  await page.route("**/*", (route) => route.abort("internetdisconnected"));
  await go("/merchant/login");
  await missing.waitFor();
  assert.match(await missing.innerText(), /لم تصل هذه الصفحة/);
  assert.equal(loads, 1, "a dropped connection reloads nothing");
  await page.unroute("**/*");
  await missing.getByRole("button", { name: "أعد المحاولة" }).click();
  await page.getByLabel("كلمة المرور", { exact: true }).waitFor();

  // the server answers but the file is gone (a deploy): one reload, never a loop
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  loads = 0;
  await page.route("**/assets/DashboardLogin-*.js", (route) => route.fulfill({ status: 404 }));
  await go("/merchant/login");
  await missing.waitFor();
  assert.equal(loads, 1, "a file that is gone reloads the page once");
  await page.context().close();
}

/** G-20: a dashboard is open, the connection drops, and a screen is opened from its menu. */
async function screenNotArrived(context) {
  const page = await context.newPage();
  await page.goto(`${base}/merchant/stores/${runId}/dashboard`);
  // Chrome reads a stale public answer again behind the page and never says when it is done
  await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => undefined);
  const menu = page.getByRole("navigation", { name: "تنقل لوحة التاجر" });
  await page.route("**/*", (route) => route.abort("internetdisconnected"));
  await menu.getByRole("button", { name: "التوصيل", exact: true }).click();
  await menu.getByRole("button", { name: "أسعار المحافظات", exact: true }).click();
  const missing = page.getByTestId("page-not-arrived");
  await missing.first().waitFor();
  await page.waitForTimeout(500);
  assert.equal(await missing.count(), 1, "a screen of several cards says it once");
  assert.ok(await menu.isVisible(), "the menu stays");
  await page.unroute("**/*");
  await missing.getByRole("button", { name: "أعد المحاولة" }).click();
  await missing.waitFor({ state: "detached" });
  await page.getByText("سعر واحد لكلّ المحافظات").waitFor();
  await page.close();
}

/** What was typed is lost by a fresh page, so trying again asks first. */
async function typedIsAskedAbout() {
  const page = await (await browser.newContext()).newPage();
  await page.route("**/api/**", (route) => route.abort("internetdisconnected"));
  await page.goto(`${base}/market/search`);
  await page.getByTestId("connection-bar").waitFor();
  await page.locator("input").first().pressSequentially("ساعة");
  // …and the question's own code waits for the connection too: until then nothing is done
  const code = "**/assets/confirm-view-*.js";
  await page.route(code, (route) => route.abort("internetdisconnected"));
  await page.route("**/index.html", (route) => route.abort("internetdisconnected"));
  await page.getByTestId("connection-retry").click();
  await page.waitForTimeout(500);
  assert.equal(await page.locator("input").first().inputValue(), "ساعة", "no answer is a no");
  await page.unroute(code);
  await page.unroute("**/index.html");
  await page.getByTestId("connection-retry").click();
  const ask = page.getByTestId("confirm-dialog");
  await ask.getByRole("button", { name: "إلغاء" }).click();
  assert.equal(await page.locator("input").first().inputValue(), "ساعة", "nothing is lost");
  await page.getByTestId("connection-retry").click();
  await ask.getByRole("button", { name: "أعد المحاولة" }).click();
  await ask.waitFor({ state: "detached" });
  await page.context().close();
}

/** G-09: down the products, into one, and back. */
async function scrollPlaces(shop) {
  await prisma.product.createMany({
    data: Array.from({ length: 20 }, (_, index) => ({
      storeId,
      sku: `${runId}-${index}`,
      name: `منتج ${index}`,
      priceIqd: 5_000,
      stockQuantity: 5,
    })),
  });
  const page = await (
    await browser.newContext({ viewport: { width: 390, height: 700 } })
  ).newPage();
  await page.goto(`${base}${shop}/products`);
  const card = page.getByTestId("product-card").nth(10);
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const top = await page.evaluate(() => window.scrollY);
  assert.ok(top > 300, `the list is long enough to scroll (${top})`);
  await card.click();
  await page.waitForURL(/\/products\/./);
  await page.waitForFunction(() => window.scrollY === 0);
  await page.goBack();
  const near = (place) => Math.abs(window.scrollY - place) < 40;
  await page.waitForFunction(near, top);
  await page.reload();
  await page.waitForFunction(near, top);
  await page.context().close();
}

try {
  await waitUntilUp(`${base}/api/health`);
  const session = await phoneBrowser();
  browser = session.browser;

  const owner = { email: `${runId}-owner@codiq.test`, password: "OwnerOffline123!Strong" };
  await registerOwner(base, owner.email, owner.password);
  const landing = /dashboard/;
  const ownerPage = await signInPage(browser, base, { path: "/platform/login", landing, ...owner });
  await sweep(ownerPage.context(), OWNER_PATHS);

  const merchant = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `0771${digits}`,
  });
  storeId = merchant.store.id;
  const { email, password } = merchant;
  const desk = await signInPage(browser, base, {
    path: "/merchant/login",
    email,
    password,
    landing,
  });
  await sweep(
    desk.context(),
    ["", ...MERCHANT_SECTIONS].map((section) => `/merchant/stores/${runId}/dashboard/${section}`)
  );

  const product = await prisma.product.create({
    data: { storeId, sku: runId, name: "غلاية", priceIqd: 25_000, stockQuantity: 5 },
  });
  const shop = `/store/${runId}`;
  const account = ["login", "register", "orders", "wishlist", "returns", "addresses", "messages"];
  const visitor = await browser.newContext();
  await sweep(visitor, [
    ...MARKET_PATHS.map((path) => path.replace(":slug", runId)),
    ...["", "/products", `/products/${product.id}`, "/cart", "/checkout", "/track", "/help"].map(
      (path) => `${shop}${path}`
    ),
    ...account.map((path) => `${shop}/account/${path}`),
    ...["/", "/status", "/legal/terms", "/merchant/login", "/staff/login", "/platform/login"],
  ]);

  if (!only || only === "steps") {
    await codeNotArrived();
    await screenNotArrived(desk.context());
    await typedIsAskedAbout();
    await scrollPlaces(shop);
  }

  assert.deepEqual(found, [], `without a connection:\n${found.join("\n")}`);
  assert.deepEqual(session.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "offline-browser", status: "passed" }));
} finally {
  await browser?.close();
  if (storeId) await prisma.store.delete({ where: { id: storeId } }).catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
}
