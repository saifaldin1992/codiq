/** Signing in through the real form, and a platform owner to sign in as — for browser suites. */
import assert from "node:assert/strict";

export async function signInPage(browser, base, { path, email, password, landing, viewport }) {
  const context = await browser.newContext({ viewport: viewport ?? { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${base}${path}`);
  await page.locator('input[name="identifier"], input[type="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(password);
  await page.keyboard.press("Enter");
  await page.waitForURL(landing, { timeout: 20000 });
  return page;
}

/** A fresh platform owner (the server must run with CODIQ_ALLOW_OWNER_REGISTRATION=true). */
export async function registerOwner(base, email, password) {
  const registered = await fetch(`${base}/api/auth/platform/register`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ email, password, displayName: "مالك" }),
  });
  assert.ok([200, 201].includes(registered.status), `owner register ${registered.status}`);
}

/** A merchant with one empty store whose slug is `runId`; returns his sign-in and the store. */
export async function merchantWithStore(
  prisma,
  registerMerchantDirect,
  { runId, phone, openStore = (data) => prisma.store.create({ data }) }
) {
  const email = `${runId}@codiq.test`;
  const password = "ClientReview!2026Strong";
  const reg = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر",
    phone,
    email,
    password,
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.payload));
  const store = await openStore({
    merchantId: reg.payload.account.id,
    name: `متجر ${runId}`,
    slug: runId,
    defaultSubdomain: runId,
  });
  return { email, password, store };
}

/** The merchant's own sign-in form, on a page the suite already holds (a phone, say). */
export async function signInMerchantOnPage(page, base, email, password) {
  await page.goto(`${base}/merchant/login`);
  await page.getByLabel("البريد الإلكتروني أو رقم الهاتف").fill(email);
  await page.getByLabel("كلمة المرور", { exact: true }).fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL((url) => url.pathname.startsWith("/merchant/stores/"));
}

/**
 * Chromium (at CODIQ_CHROMIUM_PATH when set), and `phone(who)`: a fresh iPhone-sized context per
 * person, whose script errors land in `errors` labelled with who saw them.
 *
 * `fullBrowser`: the real Chromium in headless mode instead of Playwright's default headless
 * SHELL, which has no notification platform — showNotification() puts nothing up there (ق-322).
 */
export async function phoneBrowser({ fullBrowser = false } = {}) {
  const { chromium, devices } = await import("playwright");
  const browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH
      ? { executablePath: process.env.CODIQ_CHROMIUM_PATH }
      : fullBrowser
        ? { channel: "chromium" }
        : {}
  );
  const errors = [];
  const phone = async (who) => {
    const page = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage();
    page.on("pageerror", (error) => errors.push(`${who}: ${error}`));
    return page;
  };
  return { browser, errors, phone };
}

/** A merchant with a store, signed in on his phone. `more` as merchantWithStore takes it. */
export async function merchantOnPhone(prisma, registerMerchantDirect, base, { runId, ...more }) {
  const phone = `+9647${String(Date.now()).slice(-9)}`;
  const merchant = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone,
    ...more,
  });
  const opened = await phoneBrowser();
  const page = await opened.phone("merchant");
  await signInMerchantOnPage(page, base, merchant.email, merchant.password);
  return { ...merchant, browser: opened.browser, errors: opened.errors, page };
}

/**
 * A merchant with a store, signed in on a desktop-sized page: the dashboard's own screens.
 * `registerMerchantDirect` is passed in, as to merchantWithStore; `before(store)`, when given,
 * readies the store ahead of the first screen.
 */
export async function merchantDesk(prisma, registerMerchantDirect, base, runId, before) {
  const merchant = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  await before?.(merchant.store);
  const opened = await phoneBrowser();
  const page = await (
    await opened.browser.newContext({ viewport: { width: 1280, height: 900 } })
  ).newPage();
  page.on("pageerror", (error) => opened.errors.push(`merchant: ${error}`));
  await signInMerchantOnPage(page, base, merchant.email, merchant.password);
  // Settled before a test clicks the sidebar: a click during the dashboard's first loads can
  // be undone by them (seen once in five runs of api-keys.browser right after a fresh build).
  await page.waitForURL((url) => /^\/merchant\/stores\/[^/]+\/dashboard/.test(url.pathname));
  await page.waitForLoadState("networkidle");
  return { ...merchant, browser: opened.browser, errors: opened.errors, page };
}

/** A screen opened from the sidebar, under `section`; waits for its URL and its testid. */
export async function openFromMenu(page, section, label, pathEnd, testId) {
  await page.getByRole("button", { name: section, exact: true }).first().click();
  const entry = page.getByRole("button", { name: label }).first();
  await entry.waitFor();
  // The group slides open: a click while it moves can land on the entry beside this one.
  await entry.evaluate(() => {
    const moving = document.getAnimations().filter((one) => one instanceof CSSAnimation);
    const ends = moving.filter((one) => one.effect.getComputedTiming().iterations !== Infinity);
    return Promise.allSettled(ends.map((one) => one.finished)).then(() => undefined);
  });
  await entry.click();
  await page.waitForURL((url) => url.pathname.endsWith(pathEnd));
  await page.getByTestId(testId).waitFor();
}

/** On one page: `press` a button by its whole name; `shot` a screen no wider than its window. */
export const handsOn = (page) => ({
  press: (name) => page.getByRole("button", { name, exact: true }).click(),
  shot: async (name) => {
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 0) throw new Error(`${name}: wider than its window by ${wide}`);
    const folder = process.env.CODIQ_TEST_ARTIFACTS_DIR;
    if (folder) await page.screenshot({ path: `${folder}/${name}.png`, fullPage: true });
  },
});
