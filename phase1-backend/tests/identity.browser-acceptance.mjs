/**
 * ق-485 in a real browser: Codiq's own pages wear the brand guide 1.3, by day and at night.
 *
 *   · the page, a card, the words and the main button have the guide's colours, and a big heading
 *     is in Beiruti while the words are in Vazirmatn;
 *   · a card has a line round it at night only, and a field's edge is seen (3:1);
 *   · the logo is the official file, and the one drawn for a dark ground where the ground is dark;
 *   · the phone's top bar fits a phone 320 wide, and every button on it can be pressed;
 *   · every word of the pages below clears its contrast floor.
 *
 * Needs `pnpm build` first and a migrated test database.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { merchantOnPhone, registerOwner, signInPage } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { faintWords } from "./helpers/rendered-contrast.mjs";
import { contrast } from "../../tools/night-palette.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `idn${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const env = { CODIQ_ALLOW_OWNER_REGISTRATION: "true" };
const { web, base } = startWebServer({ port: 3376, dbUrl, env });

/** The guide's table: page, card, words, the main button. */
const GUIDE = {
  light: ["rgb(240, 242, 250)", "rgb(255, 255, 255)", "rgb(11, 19, 56)", "rgb(20, 80, 255)"],
  dark: ["rgb(7, 11, 31)", "rgb(18, 26, 59)", "rgb(255, 255, 255)", "rgb(43, 95, 255)"],
};
/** The line round a card: at night only. */
const LINE = { light: "rgba(255, 255, 255, 0)", dark: "rgb(38, 49, 96)" };
const PHONE_BAR = { light: "rgb(20, 80, 255)", dark: "rgb(18, 56, 201)" };
const PUBLIC = ["/", "/merchant/login", "/platform/login", "/market", "/market/stores", "/status"];
const MERCHANT = ["", "/orders", "/products", "/settings/store", "/settings/trash", "/reliability"];
const OWNER = ["", "/merchants", "/orders", "/market", "/vitals"];

const wear = (page, theme) =>
  page.addInitScript((value) => localStorage.setItem("codiq.theme", value), theme);
const rgbOf = (colour) => colour.match(/[\d.]+/g).map((part) => Number(part) / 255);
const css = (locator, name) =>
  locator.evaluate((element, property) => getComputedStyle(element)[property], name);

/** Opens each page and collects what is faint or wider than the screen. */
async function walk(page, theme, paths, problems) {
  for (const path of paths) {
    await page.goto(`${base}${path}`);
    // The market keeps a live connection open, so its page is never without a request.
    await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => undefined);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 0) problems.push(`${theme} ${path}: ${wide}px wider than the screen`);
    for (const word of await faintWords(page)) problems.push(`${theme} ${path}: ${word}`);
  }
}

/** The login page has a card, a field, a heading, words and the main button. */
async function loginWearsTheGuide(page, theme) {
  await page.goto(`${base}/merchant/login`);
  const button = page.getByRole("button", { name: "تسجيل الدخول" });
  await button.waitFor();
  const card = page.locator("[data-surface]").first();
  const heading = page.getByRole("heading").first();
  const field = page.locator("input").first();
  const seen = [
    await css(page.locator("body"), "backgroundColor"),
    await css(card, "backgroundColor"),
    await css(heading, "color"),
    await css(button, "backgroundColor"),
  ];
  assert.deepEqual(seen, GUIDE[theme], `${theme}: page, card, words, main button`);
  assert.match(await css(heading, "fontFamily"), /^"?Beiruti/, "a heading is in Beiruti");
  assert.match(await css(button, "fontFamily"), /^"?Vazirmatn/, "the words are in Vazirmatn");
  const loaded = await page.evaluate(() =>
    document.fonts.ready.then((all) =>
      [...all].filter((face) => face.status === "loaded").map((face) => face.family)
    )
  );
  for (const family of ["Beiruti", "Vazirmatn"])
    assert.ok(
      loaded.some((name) => name.includes(family)),
      `${family} arrived: ${loaded}`
    );
  const [edge, ground] = [await css(field, "borderTopColor"), await css(card, "backgroundColor")];
  const seenAs = contrast(rgbOf(edge), rgbOf(ground));
  assert.ok(seenAs >= 3, `${theme}: a field's edge is ${seenAs} on its card`);
  const line = /(rgba?\([^)]*\)) 0px 0px 0px 1px/.exec(await css(card, "boxShadow"))?.[1];
  assert.equal(line, LINE[theme], `${theme}: the line round a card`);
  const shown = page.locator(
    '[data-testid="brand-logo"] img:visible, img[data-testid="brand-logo"]:visible'
  );
  assert.equal(await shown.count(), 1, "one logo is shown");
  const file = await shown.getAttribute("src");
  assert.equal(file.includes("on-dark"), theme === "dark", `${theme}: ${file}`);
}

/** The bar on a small phone: its colour, and each of its buttons under the finger. */
async function phoneBarFits(page, theme) {
  await page.setViewportSize({ width: 320, height: 640 });
  const bar = page.locator("header").first();
  await bar.waitFor();
  assert.equal(await css(bar, "backgroundColor"), PHONE_BAR[theme], `${theme}: the phone's bar`);
  const covered = await bar.evaluate((element) =>
    [...element.querySelectorAll("button, a")]
      .filter((control) => control.checkVisibility())
      .filter((control) => {
        const box = control.getBoundingClientRect();
        const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return !control.contains(top);
      })
      .map((control) => control.getAttribute("aria-label") ?? control.textContent)
  );
  assert.deepEqual(covered, [], `${theme}: every button of the bar can be pressed`);
}

let desk;
try {
  await waitUntilUp(`${base}/api/health`);
  desk = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId });
  const own = `/merchant/stores/${desk.store.slug}/dashboard`;
  const ownerSign = { email: `${runId}.owner@codiq.test`, password: "OwnerPass123!Strong" };
  await registerOwner(base, ownerSign.email, ownerSign.password);
  const owner = await signInPage(desk.browser, base, {
    ...ownerSign,
    path: "/platform/login",
    landing: /\/platform\/dashboard/,
  });
  owner.on("pageerror", (error) => desk.errors.push(`owner: ${error}`));

  const problems = [];
  for (const theme of ["light", "dark"]) {
    const visitor = await (
      await desk.browser.newContext({ viewport: { width: 375, height: 800 } })
    ).newPage();
    visitor.on("pageerror", (error) => desk.errors.push(`visitor: ${error}`));
    for (const page of [visitor, desk.page, owner]) await wear(page, theme);
    await loginWearsTheGuide(visitor, theme);
    await walk(visitor, theme, PUBLIC, problems);
    await desk.page.goto(`${base}${own}`);
    await phoneBarFits(desk.page, theme);
    await walk(
      desk.page,
      theme,
      MERCHANT.map((path) => own + path),
      problems
    );
    await walk(
      owner,
      theme,
      OWNER.map((path) => `/platform/dashboard${path}`),
      problems
    );
    await visitor.context().close();
  }
  assert.deepEqual(problems, [], `pages to mend:\n  ${problems.join("\n  ")}`);
  assert.deepEqual(desk.errors, [], "no script error");
  console.log(JSON.stringify({ suite: "identity", status: "passed" }));
} finally {
  await desk?.browser.close();
  await killTree(web);
  if (desk) await prisma.store.delete({ where: { id: desk.store.id } }).catch(() => undefined);
  await prisma.$disconnect();
}
