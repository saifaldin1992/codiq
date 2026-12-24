/**
 * ق-453 (1), ق-482 in a real browser: a store's look is its own, whatever Codiq's colours become.
 *
 * Every colour of the platform's palette is replaced on its way to the browser, by day and by
 * night, as the day the identity changes. Then:
 *   · Codiq's own page shows the new colours (so the replacement is real);
 *   · a store that chose no colour, and one that chose, look exactly as they did before;
 *   · so do a store's page outside its frame (the forgotten password) and a dialog's layer;
 *   · in the merchant's dashboard, the preview of his store stays as it was too;
 *   · leaving a store for Codiq's page gives Codiq's colours back.
 *
 * Needs `pnpm build` first and a migrated test database.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { merchantDesk } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `hue${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3373, dbUrl });

const ROLES = [
  "--codiq-accent",
  "--codiq-accent-hover",
  "--codiq-accent-strong",
  "--codiq-accent-soft",
  "--codiq-canvas",
  "--codiq-surface",
  "--codiq-text",
  "--codiq-text-secondary",
  "--codiq-border",
  "--codiq-danger",
  "--codiq-success",
  "--codiq-brand-deep",
  "--primary",
  "--ring",
];
const NEW_COLOUR = "#ff00aa";

/** The platform's palette, day and night, with every colour replaced; the stores' is not touched. */
function repaint(css) {
  let blocks = 0;
  const out = css.replace(/(:root(?:\.dark)?)\{([^{}]*--codiq-canvas:[^{}]*)\}/g, (_, at, body) => {
    blocks += 1;
    const painted = body.replace(
      /(--[a-z-]+):(?:#[0-9a-f]{3,8}|oklch\([^)]*\))/gi,
      `$1:${NEW_COLOUR}`
    );
    return `${at}{${painted}}`;
  });
  return { out, blocks };
}

/** What `selector` is drawn with: each role's value there, and the colours it paints. */
const lookOf = (page, selector) =>
  page
    .locator(selector)
    .first()
    .evaluate((element, roles) => {
      const style = getComputedStyle(element);
      const values = roles.map((role) => [role, style.getPropertyValue(role).trim()]);
      return Object.fromEntries([
        ...values,
        ["painted", style.color],
        ["body", getComputedStyle(document.body).backgroundColor],
        ["font", style.fontFamily],
      ]);
    }, ROLES);

let browser;
let storeIds = [];
try {
  await waitUntilUp(`${base}/api/health`);
  const desk = await merchantDesk(prisma, registerMerchantDirect, base, runId);
  browser = desk.browser;
  const plain = desk.store;
  const chosen = await prisma.store.create({
    data: {
      merchantId: plain.merchantId,
      name: `متجر ${runId} ب`,
      slug: `${runId}b`,
      defaultSubdomain: `${runId}b`,
      themeAccent: "#0f766e",
    },
  });
  storeIds = [plain.id, chosen.id];

  const PAGES = {
    "a store with no colour": [`/store/${plain.slug}`, '[data-testid="storefront-shell"]'],
    "a store with a colour": [`/store/${chosen.slug}`, '[data-testid="storefront-shell"]'],
    "what a dialog inherits": [`/store/${plain.slug}`, "body"],
    "a store's forgotten password": [`/store/${plain.slug}/account/forgot-password`, "form"],
  };
  const PREVIEW = '[data-testid="theme-preview"]';

  /** Every look, by day and by night, in one browser context. */
  async function looks(context) {
    const page = await context.newPage();
    page.on("pageerror", (error) => desk.errors.push(String(error)));
    const seen = {};
    for (const [when, choice] of [
      ["day", "light"],
      ["night", "dark"],
    ]) {
      await page.goto(`${base}/`);
      await page.evaluate((value) => localStorage.setItem("codiq.theme", value), choice);
      await page.reload();
      await page.locator("h1").first().waitFor();
      seen[`Codiq's page, ${when}`] = await lookOf(page, "body");
      for (const [name, [path, selector]] of Object.entries(PAGES)) {
        await page.goto(`${base}${path}`);
        await page.locator(selector).first().waitFor();
        if (path.includes(chosen.slug))
          await page.locator("style[data-store-theme]").waitFor({ state: "attached" });
        seen[`${name}, ${when}`] = await lookOf(page, selector);
      }
      await page.goto(`${base}/merchant/stores/${plain.slug}/dashboard/settings/storefront`);
      await page.locator(PREVIEW).waitFor();
      seen[`the preview in the dashboard, ${when}`] = await lookOf(page, PREVIEW);
    }
    // Out of the store and back to Codiq without a reload: Codiq's colours return.
    await page.goto(`${base}/`);
    await page.locator("h1").first().waitFor();
    const codiqs = await lookOf(page, "body");
    await page.goto(`${base}/store/${plain.slug}`);
    await page.getByTestId("storefront-shell").waitFor();
    await page.evaluate(() => {
      history.pushState(null, "", "/");
    });
    await page.locator("h1").first().waitFor();
    assert.deepEqual(await lookOf(page, "body"), codiqs, "Codiq's page takes its colours back");
    await page.close();
    return seen;
  }

  const context = desk.page.context();
  const before = await looks(context);
  let repainted = 0;
  await context.route(/\/assets\/[^/]+\.css$/, async (route) => {
    const answer = await route.fetch();
    const { out, blocks } = repaint(await answer.text());
    repainted += blocks;
    await route.fulfill({ response: answer, body: out });
  });
  const after = await looks(context);
  assert.ok(repainted >= 2, "Codiq's day and night palettes were both found and replaced");

  const changed = [];
  for (const [name, look] of Object.entries(before)) {
    if (name.startsWith("Codiq's page")) {
      assert.equal(after[name]["--codiq-accent"], NEW_COLOUR, `${name} shows the new colour`);
      continue;
    }
    // Behind the preview is the merchant's dashboard, which is Codiq's.
    if (name.startsWith("the preview")) delete look.body;
    for (const [role, value] of Object.entries(look))
      if (after[name][role] !== value)
        changed.push(`${name}: ${role} ${value} → ${after[name][role]}`);
  }
  assert.deepEqual(changed, [], `the stores followed Codiq's colours:\n  ${changed.join("\n  ")}`);
  assert.equal(before["a store with a colour, day"]["--codiq-accent"], "#0f766e", "its own colour");
  assert.deepEqual(desk.errors, [], "no script error");
  console.log(JSON.stringify({ suite: "store-colours", status: "passed", repainted }));
} finally {
  await browser?.close();
  await killTree(web);
  for (const id of storeIds) await prisma.store.delete({ where: { id } }).catch(() => undefined);
  await prisma.$disconnect();
}
