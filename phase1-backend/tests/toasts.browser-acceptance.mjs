/**
 * ق-285 in a real browser: a quick confirmation is a toast that leaves on its own; an error
 * is not — it stays beside the thing that caused it.
 *
 * The landing page's «الترقية إلى هذه الباقة» used to report a refusal with `toast.error`,
 * a red line that vanished in four seconds. Now the refusal stays under that plan's button,
 * and only the success pops up.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { phoneBrowser, signInMerchantOnPage } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";
import { merchantWithListedStore } from "./helpers/market-store.mjs";

const runId = `toast${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3307, dbUrl });

let browser;
const storeIds = [];
try {
  await waitUntilUp(`${base}/api/health`);
  const password = "ToastsOnly!2026";
  const { email, store } = await merchantWithListedStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+96478${digits}7`.slice(0, 14),
    password,
  });
  storeIds.push(store.id);

  const session = await phoneBrowser();
  browser = session.browser;
  const merchant = await session.phone("merchant");
  await signInMerchantOnPage(merchant, base, email, password);
  await merchant.goto(`${base}/`);
  const upgrade = merchant.getByRole("button", { name: "الترقية إلى هذه الباقة" }).first();
  await upgrade.waitFor();
  const planCode = (await upgrade.getAttribute("data-testid")).replace("plan-cta-", "");

  // A refusal: the server's own words, under the button, and no toast.
  const refusal = "لديك طلب ترقية قيد المراجعة.";
  await merchant.route("**/api/merchant/subscription/upgrade-request", (route) =>
    route.fulfill({
      status: 409,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "UPGRADE_PENDING", message: refusal } }),
    })
  );
  await upgrade.click();
  const card = merchant.getByTestId(`plan-cta-${planCode}`).locator("xpath=..");
  await card.getByRole("alert").filter({ hasText: refusal }).waitFor();
  assert.equal(
    await merchant.locator("[data-sonner-toast]").count(),
    0,
    "ق-285: an error is never a toast"
  );

  // A success: a toast, and the refusal is gone.
  await merchant.unroute("**/api/merchant/subscription/upgrade-request");
  await merchant.route("**/api/merchant/subscription/upgrade-request", (route) =>
    route.fulfill({ status: 201, contentType: "application/json", body: "{}" })
  );
  await upgrade.click();
  await merchant
    .locator("[data-sonner-toast]")
    .filter({ hasText: "أُرسل طلبك وسيراجعه فريق المنصة." })
    .waitFor();
  assert.equal(await card.getByRole("alert").count(), 0, "the old refusal is cleared");

  assert.deepEqual(session.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "toasts-browser", ok: true }));
} finally {
  await browser?.close();
  await prisma.store
    .updateMany({ where: { id: { in: storeIds } }, data: { marketStatus: "unlisted" } })
    .catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
}
