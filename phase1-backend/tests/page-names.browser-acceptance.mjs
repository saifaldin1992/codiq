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

try {
  await waitUntilUp(`${base}/api/health`);
  desk = await merchantDesk(prisma, registerMerchantDirect, base, runId);
  const { page, store, browser } = desk;
  await names(page, `/merchant/stores/${store.slug}/dashboard`, [
    [`/orders/${randomUUID()}`, "تفاصيل الطلب"],
    ["/orders/completed", "طلبات مكتملة"],
    ["/orders", "جميع الطلبات"],
    ["/stores/manage", "إعدادات المتجر"],
    ["/account/notifications", "الإشعارات"],
    ["/no-such-page", "الصفحة غير موجودة"],
  ]);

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
