/**
 * ق-380 in a real browser — a page says what it is, and a missing one says it is missing:
 *
 *   an order's page is «تفاصيل الطلب» and an old status link carries its status, for the merchant
 *   and for the owner; the two paths the menu no longer lists open under the name of the screen
 *   they show; an address with no page says so. A store link that leads nowhere says the store is
 *   not there instead of loading for ever, on every page of it, and a store whose details fail to
 *   arrive offers another try that works.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { killTree } from "./helpers/child-process.mjs";
import { merchantDesk, registerOwner, signInPage } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `pgname${Date.now().toString(36)}`;
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");
const { web, base } = startWebServer({
  port: 3347,
  dbUrl,
  env: { CODIQ_ALLOW_OWNER_REGISTRATION: "true" },
});

let desk;
const wrong = [];
/** Opens each path and compares the page's own heading with the name it should carry. */
async function names(page, root, expected) {
  for (const [path, name] of expected) {
    await page.goto(`${base}${root}${path}`);
    const heading = page.getByRole("heading", { level: 1 }).first();
    await heading.waitFor();
    const shown = (await heading.innerText()).trim();
    if (shown !== name) wrong.push(`${root}${path}: «${shown}», not «${name}»`);
  }
}

/**
 * ق-486 — on a phone, every place «المزيد» lists is two taps away and opens a built page under
 * its own name; the bar itself marks where he is. Returns the names, to read what the menu holds.
 */
async function everyPlace(page, who, bar) {
  await page.setViewportSize({ width: 390, height: 844 });
  const foot = page.getByTestId("phone-bar");
  assert.deepEqual(
    (await foot.innerText()).split(/\s*\n\s*/).filter(Boolean),
    bar,
    `${who}: the bar`
  );
  const more = foot.getByRole("button", { name: "المزيد" });
  const entries = page.getByTestId("all-sections-entry");
  const listed = [];
  for (let at = 0; !at || at < listed.length; at += 1) {
    await more.click();
    await entries.first().waitFor();
    if (!at) listed.push(...(await entries.allInnerTexts()).map((text) => text.trim()));
    await entries.nth(at).click();
    await page.getByTestId("all-sections").waitFor({ state: "detached" });
    const heading = page.getByRole("heading", { level: 1 }).first();
    const shown = (await heading.innerText()).trim();
    if (shown !== listed[at]) wrong.push(`${who}: «${listed[at]}» opens «${shown}»`);
    if (await page.getByTestId("dashboard-missing-page").count())
      wrong.push(`${who}: «${listed[at]}» opens no page`);
  }
  return listed;
}

try {
  await waitUntilUp(`${base}/api/health`);
  desk = await merchantDesk(prisma, registerMerchantDirect, base, runId);
  const { page, store, browser } = desk;
  await names(page, `/merchant/stores/${store.slug}/dashboard`, [
    [`/orders/${randomUUID()}`, "تفاصيل الطلب"],
    ["/orders/completed", "طلبات مكتملة"],
    ["/orders", "كلّ الطلبات"],
    ["/stores/manage", "معلومات المتجر"], // an older address: the page it opens now
    ["/account/notifications", "الإشعارات"],
    ["/no-such-page", "الصفحة غير موجودة"],
  ]);

  const mine = ["الرئيسيّة", "الطلبات", "المنتجات", "المزيد"];
  await page.goto(`${base}/merchant/stores/${store.slug}/dashboard`);
  const places = await everyPlace(page, "merchant", mine);
  assert.ok(places.length > 40, `the sheet lists the whole menu (${places.length})`);
  assert.ok(!places.includes("الكاشير"), "no till before a device is paired");
  await prisma.posDevice.create({
    data: { storeId: store.id, label: "كاشير ١", deviceShort: "NAME1" },
  });
  await page.goto(`${base}/merchant/stores/${store.slug}/dashboard`);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator("aside").first().getByRole("button", { name: "الكاشير", exact: true }).click();
  await page.waitForURL(/\/till$/);

  const email = `${runId}-owner@codiq.test`;
  const password = "OwnerPageNames123!Strong";
  await registerOwner(base, email, password);
  const landing = /platform\/dashboard/;
  const owner = await signInPage(browser, base, {
    path: "/platform/login",
    email,
    password,
    landing,
  });
  await names(owner, "/platform/dashboard", [
    [`/orders/${randomUUID()}`, "تفاصيل الطلب"],
    ["/orders/completed", "طلبات مكتملة"],
    ["/no-such-page", "الصفحة غير موجودة"],
  ]);
  await owner.goto(`${base}/platform/dashboard`);
  await everyPlace(owner, "owner", ["الرئيسيّة", "التجار", "الرسائل", "المراقبة", "المزيد"]);
  assert.deepEqual(wrong, [], `pages under the wrong name:\n${wrong.join("\n")}`);

  const shopper = await (await browser.newContext()).newPage();
  for (const path of ["", "/products", "/cart", "/account/login"]) {
    await shopper.goto(`${base}/store/${runId}-nowhere${path}`);
    const missing = shopper.getByTestId("store-not-found");
    await missing.waitFor({ timeout: 10_000 });
    assert.match(await missing.innerText(), /المتجر غير موجود/, path);
    assert.equal(await shopper.getByTestId("storefront-shell").count(), 0, "no shop around it");
  }
  await shopper.goto(`${base}/store/${store.slug}`);
  await shopper.getByTestId("home-headline").waitFor();

  // A failure that is not «no such store»: the page says it, and the second try succeeds.
  let failures = 0;
  await shopper.route("**/public-config", (route) => {
    failures += 1;
    return route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
  });
  await shopper.reload();
  const again = shopper.getByRole("button", { name: "إعادة المحاولة" });
  await again.waitFor({ timeout: 10_000 });
  assert.equal(await shopper.getByTestId("store-not-found").count(), 0, "it is there, only slow");
  assert.ok(failures > 0, "the failure was served");
  await shopper.unroute("**/public-config");
  await again.click();
  await shopper.getByTestId("home-headline").waitFor();

  assert.deepEqual(desk.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "page-names", status: "passed" }));
} finally {
  await desk?.browser.close();
  await prisma.store.deleteMany({ where: { slug: runId } }).catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
}
