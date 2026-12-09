/**
 * ق-283 in a real browser: the day/night switch.
 *
 * A merchant opens his dashboard (day by default), taps the switch: the page turns to the
 * night palette and stays so after a reload. Another tap: «حسب الجهاز», which follows the
 * device — night on a dark device, day on a light one.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { signInMerchantOnPage } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";
import { merchantWithListedStore } from "./helpers/market-store.mjs";

const runId = `theme${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3308, dbUrl });

let browser;
const storeIds = [];
try {
  await waitUntilUp(`${base}/api/health`);
  const password = "DayAndNight!2026";
  const { email, store } = await merchantWithListedStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+96478${digits}8`.slice(0, 14),
    password,
  });
  storeIds.push(store.id);

  const { chromium } = await import("playwright");
  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await signInMerchantOnPage(page, base, email, password);

  const isDark = () => page.evaluate(() => document.documentElement.classList.contains("dark"));
  const canvas = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--codiq-canvas").trim()
    );
  // The sidebar is drawn twice (desktop, and the closed phone drawer): the visible one.
  const toggle = page.locator('[data-testid="theme-toggle"]:visible');
  await toggle.waitFor();
  assert.equal(await isDark(), false, "day by default, even on a dark device");
  const dayCanvas = await canvas();
  assert.equal(await toggle.getAttribute("aria-label"), "المظهر: نهاري — اضغط للتبديل");

  await toggle.click();
  assert.equal(await isDark(), true, "one tap: night");
  assert.notEqual(await canvas(), dayCanvas, "the night palette is the one in force");
  await page.reload();
  await toggle.waitFor();
  assert.equal(await isDark(), true, "the choice survives a reload");

  await toggle.click();
  assert.equal(await toggle.getAttribute("aria-label"), "المظهر: حسب الجهاز — اضغط للتبديل");
  assert.equal(await isDark(), true, "«حسب الجهاز» on a dark device is night");
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForFunction(() => !document.documentElement.classList.contains("dark"));

  await toggle.click();
  assert.equal(await isDark(), false, "and round to day");
  assert.deepEqual(errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "theme-toggle-browser", ok: true }));
} finally {
  await browser?.close();
  await prisma.store
    .updateMany({ where: { id: { in: storeIds } }, data: { marketStatus: "unlisted" } })
    .catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
}
