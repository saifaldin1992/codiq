/**
 * ق-508 (الشغلة 108) in a real browser — «نغير لون وننشره: يتغير بالموقع واللوحات والسوق والأيقونة،
 * ومتاجر الناس ما تتغير، والرجوع بضغطة»:
 *   · the preview takes the colour while the page around it, and everybody else, keep the old one;
 *   · a colour whose words cannot be read stops the publish, and one press mends it;
 *   · published, it shows on the site, the owner's and the merchant's dashboards, the market and the
 *     tab's icon, with the font and the buttons; a store looks exactly as it did;
 *   · one press brings the earlier look back.
 *
 * Needs `pnpm build` first and a migrated test database.
 */
import assert from "node:assert/strict";
import { merchantDesk, registerOwner, signInPage } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `look${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({
  port: 3379,
  dbUrl,
  env: { CODIQ_ALLOW_OWNER_REGISTRATION: "true" },
});
const GREEN = "#0f766e";
const BLUE = "#1450ff";
const PALE = "#ffe600";

/** What an element is drawn with, once its page has drawn it. */
async function lookOf(page, selector) {
  await page.locator(selector).first().waitFor();
  // A screen still loading may swap the element under the reader; one off the page has no style.
  const look = await page.waitForFunction((where) => {
    const node = document.querySelector(where);
    const style = node && getComputedStyle(node);
    const read = (name) => style.getPropertyValue(name).trim();
    if (!style || !read("--codiq-accent")) return null;
    return {
      accent: read("--codiq-accent"),
      fill: read("--codiq-accent-fill"),
      radius: read("--codiq-button-radius"),
      font: style.fontFamily,
      page: getComputedStyle(document.body).backgroundColor,
    };
  }, selector);
  return look.jsonValue();
}
/** A colour field answers its own typing, not the browser's colour window. */
const pick = (page, name, colour) =>
  page.getByTestId(`identity-${name}`).locator("input").fill(colour);
const head = async (path) => (await fetch(`${base}${path}`)).text();

let browser;
let storeId;
await prisma.platformIdentityVersion.deleteMany();
await prisma.$executeRawUnsafe(
  "TRUNCATE TABLE storefront_rate_limits, platform_owner_sessions, platform_owners CASCADE"
);
try {
  await waitUntilUp(`${base}/api/health`);
  const desk = await merchantDesk(prisma, registerMerchantDirect, base, runId);
  browser = desk.browser;
  storeId = desk.store.id;
  const store = `/store/${desk.store.slug}`;
  const email = `${runId}.owner@codiq.test`;
  const password = "LookOwnerPass123!";
  await registerOwner(base, email, password);
  const owner = await signInPage(browser, base, {
    path: "/platform/login",
    ...{ email, password },
    landing: /\/platform\/dashboard/,
    viewport: { width: 1280, height: 900 },
  });
  const errors = desk.errors;
  owner.on("pageerror", (error) => errors.push(`owner: ${error}`));

  const visitor = await (await browser.newContext()).newPage();
  visitor.on("pageerror", (error) => errors.push(`visitor: ${error}`));
  const seen = async (path, selector) => {
    await visitor.goto(`${base}${path}`);
    return lookOf(visitor, selector);
  };
  const SHELL = '[data-testid="storefront-shell"]';
  const storeBefore = await seen(store, SHELL);
  assert.equal((await seen("/", "h1")).accent, BLUE, "the site starts with the guide's colour");
  assert.ok(!(await head("/")).includes("codiq-identity"), "and nothing is written into it");

  // ── tried, and seen by nobody else ──
  await owner.goto(`${base}/platform/dashboard/look`);
  const PREVIEW = '[data-testid="identity-preview"]';
  assert.ok(await owner.getByTestId("identity-publish").isDisabled(), "nothing to publish yet");
  await pick(owner, "accent", PALE);
  await owner.getByTestId("identity-accent-unreadable").waitFor();
  assert.ok(await owner.getByTestId("identity-publish").isDisabled(), "pale: publishing is shut");
  await owner.getByTestId("identity-accent-fix").click();
  await owner.getByTestId("identity-accent-unreadable").waitFor({ state: "detached" });
  assert.ok(await owner.getByTestId("identity-publish").isEnabled(), "mended: it opens");
  await pick(owner, "accent", GREEN);
  await owner.getByTestId("identity-font-cairo").click();
  await owner.getByTestId("identity-buttons-square").click();
  assert.equal((await lookOf(owner, PREVIEW)).accent, GREEN, "the preview wears it");
  assert.equal((await lookOf(owner, "h1")).accent, BLUE, "the page around it does not");
  assert.equal((await seen("/", "h1")).accent, BLUE, "nor does the site");

  // ── the server refuses what the button would not send ──
  const refused = await owner.evaluate(async (accent) => {
    const body = new FormData();
    body.append("accent", accent);
    const answer = await fetch("/api/platform/look", { method: "POST", body });
    return [answer.status, (await answer.json()).error.code];
  }, PALE);
  assert.deepEqual(refused, [422, "IDENTITY_UNREADABLE"], "a pale colour is refused there too");

  // ── published ──
  const reloaded = owner.waitForEvent("load");
  await owner.getByTestId("identity-publish").click();
  await owner.getByTestId("identity-done").waitFor();
  await reloaded;
  const everywhere = {
    "the owner's dashboard": await lookOf(owner, "h1"),
    "the site": await seen("/", "h1"),
    "the market": await seen("/market", "main"),
  };
  await desk.page.goto(`${base}/merchant/stores/${desk.store.slug}/dashboard`);
  everywhere["the merchant's dashboard"] = await lookOf(desk.page, "main");
  for (const [place, look] of Object.entries(everywhere)) {
    assert.equal(look.accent, GREEN, `${place} wears the colour`);
    assert.equal(look.radius, "0.35rem", `${place} wears the buttons`);
    assert.match(look.font, /Cairo/, `${place} wears the font`);
  }
  await visitor.waitForFunction(() => document.fonts.check('16px "Cairo"', "كودك"));

  const site = await head("/");
  assert.ok(site.includes('href="/codiq-icon-small.svg?v=1"'), "the tab asks for a new icon");
  assert.ok(site.includes(`name="theme-color" content="${GREEN}"`), "the phone's bar follows");
  for (const icon of ["/codiq-icon-small.svg", "/market-icon.svg"]) {
    const drawn = (await head(icon)).toLowerCase();
    assert.ok(drawn.includes(GREEN) && !drawn.includes(BLUE), `${icon} is drawn in it`);
  }
  const manifest = JSON.parse(await head("/market.webmanifest"));
  assert.equal(manifest.theme_color, GREEN, "and the market on a home screen");

  assert.deepEqual(await seen(store, SHELL), storeBefore, "the store looks exactly as it did");
  assert.ok(!(await head(store)).includes("codiq-icon-small.svg?v="), "its head keeps its icon");

  // ── back, by one press ──
  await owner.getByTestId("identity-version-1").waitFor();
  const back = owner.waitForEvent("load");
  await owner.getByTestId("identity-restore-0").click();
  await back;
  await owner.getByTestId("identity-version-2").waitFor();
  assert.equal((await lookOf(owner, "h1")).accent, BLUE, "the guide's colour is back");
  assert.equal((await seen("/", "h1")).radius, "9999px", "and its buttons, on the site");
  const forward = owner.waitForEvent("load");
  await owner.getByTestId("identity-restore-1").click();
  await forward;
  await owner.getByTestId("identity-version-3").waitFor();
  assert.equal((await lookOf(owner, "h1")).accent, GREEN, "and the green one, from the list");

  assert.deepEqual(errors, [], "no script error");
  console.log(JSON.stringify({ suite: "platform-look", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.platformIdentityVersion.deleteMany();
  if (storeId) await prisma.store.delete({ where: { id: storeId } }).catch(() => undefined);
  await prisma.$disconnect();
}
