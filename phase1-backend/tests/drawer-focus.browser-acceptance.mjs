/**
 * المرحلة 21-هـ — keyboard focus and the dashboards' phone menu (the drawer at 390px).
 *   • closed, it is parked off screen: none of its controls can take focus;
 *   • opened, focus goes into it and Tab keeps it there;
 *   • Escape closes it and gives focus back to «فتح القائمة».
 * Checked on the owner's dashboard and a merchant's; staff dashboards share the component.
 * Then the product's share image, a modal built by hand: the same three rules.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";
import { registerOwner, signInPage } from "./helpers/browser-session.mjs";
import { merchantWithListedStore } from "./helpers/market-store.mjs";

const port = 3302;
const base = `http://127.0.0.1:${port}`;
const runId = `drw${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");

const { web } = startWebServer({ port, dbUrl, env: { CODIQ_ALLOW_OWNER_REGISTRATION: "true" } });
const phone = { width: 390, height: 844 };
const storeIds = [];
let browser;

const inDrawer = (page) =>
  page.evaluate(() => Boolean(document.activeElement?.closest("aside.fixed")));

async function checkDrawer(page, who) {
  const opener = page.getByRole("button", { name: "فتح القائمة" });
  await opener.waitFor();
  // Closed: nothing in the hidden menu can take focus, so Tab never lands there.
  const reachable = await page.evaluate(
    () =>
      [...document.querySelectorAll("aside.fixed a[href], aside.fixed button")].filter((item) => {
        item.focus();
        return document.activeElement === item;
      }).length
  );
  assert.equal(reachable, 0, `${who}: ${reachable} controls of the closed menu take focus`);
  // Open: focus moves in, and Tab stays in.
  await opener.click();
  await page.waitForTimeout(300);
  assert.equal(await inDrawer(page), true, `${who}: opening the menu moves focus into it`);
  for (let step = 0; step < 60; step += 1) {
    await page.keyboard.press(step % 7 === 6 ? "Shift+Tab" : "Tab");
    assert.equal(await inDrawer(page), true, `${who}: Tab ${step + 1} left the open menu`);
  }
  // Escape: closed, and focus is back on the button that opened it.
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  const closed = await page.evaluate(() =>
    document.querySelector("aside.fixed")?.className.includes("translate-x-full")
  );
  assert.equal(closed, true, `${who}: Escape closes the menu`);
  const back = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
  assert.equal(back, "فتح القائمة", `${who}: focus returns to the menu button`);
}

try {
  await waitUntilUp(`${base}/api/health`);
  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );

  const ownerEmail = `${runId}-owner@codiq.test`;
  const ownerPassword = "OwnerDrawer123!Strong";
  await registerOwner(base, ownerEmail, ownerPassword);
  const owner = await signInPage(browser, base, {
    path: "/platform/login",
    email: ownerEmail,
    password: ownerPassword,
    landing: /dashboard/,
    viewport: phone,
  });
  await checkDrawer(owner, "owner");

  const password = "DrawerFocus!2026Strong";
  const { email, store, product } = await merchantWithListedStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+96477${digits}2`.slice(0, 14),
    password,
  });
  storeIds.push(store.id);
  const merchant = await signInPage(browser, base, {
    path: "/merchant/login",
    email,
    password,
    landing: /dashboard/,
    viewport: phone,
  });
  await checkDrawer(merchant, "merchant");

  // The product's share image, a hand-built modal like the order print sheet: focus goes in,
  // stays in, and Escape gives it back to the button that opened it.
  await merchant.goto(`${base}/merchant/stores/${store.slug}/dashboard/products`);
  const shareButton = merchant.getByTestId(`product-share-${product.sku}`);
  await shareButton.click();
  const inShare = () =>
    merchant.evaluate(() => Boolean(document.activeElement?.closest("[data-testid=share-card]")));
  await merchant.getByTestId("share-card").waitFor();
  assert.equal(await inShare(), true, "opening the share image moves focus into it");
  for (let step = 0; step < 15; step += 1) {
    await merchant.keyboard.press("Tab");
    assert.equal(await inShare(), true, `share image: Tab ${step + 1} left it`);
  }
  await merchant.keyboard.press("Escape");
  await merchant.getByTestId("share-card").waitFor({ state: "detached" });
  assert.equal(
    await shareButton.evaluate((element) => document.activeElement === element),
    true,
    "Escape closes the share image and focus is back on its button"
  );

  console.log(JSON.stringify({ suite: "drawer-focus", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  for (const id of storeIds) await prisma.store.delete({ where: { id } }).catch(() => undefined);
  await prisma.$disconnect();
}
