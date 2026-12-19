/**
 * ق-323 in a real browser — «مفاتيح API».
 *
 *   The merchant finds «مفاتيح API» under «الإعدادات», names a key and makes it; the secret is
 *   shown once and works from outside the browser; a reload no longer shows it; «ألغِ» asks,
 *   then the key stops working.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import {
  merchantWithStore,
  phoneBrowser,
  signInMerchantOnPage,
} from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `apikui${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3293, dbUrl });

let browser;
const summary = {};
try {
  await waitUntilUp(`${base}/api/health`);
  const { email, password, store } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  const opened = await phoneBrowser();
  browser = opened.browser;
  const page = await (
    await browser.newContext({ viewport: { width: 1280, height: 900 } })
  ).newPage();
  page.on("pageerror", (error) => opened.errors.push(`merchant: ${error}`));
  await signInMerchantOnPage(page, base, email, password);

  await page.getByRole("button", { name: "الإعدادات" }).first().click();
  await page.getByRole("button", { name: "مفاتيح API" }).first().click();
  await page.getByTestId("api-keys").waitFor();
  await page.getByText("لا مفاتيح بعد.").waitFor();
  await page.getByTestId("api-key-name").fill("برنامج المخزن");
  await page.getByTestId("api-key-create").click();
  const shown = page.getByTestId("api-key-secret");
  await shown.waitFor();
  const secret = (await shown.locator("code").textContent())?.trim() ?? "";
  assert.match(secret, /^cdq_[A-Za-z0-9_-]{43}$/);
  await page.getByText("برنامج المخزن").waitFor();
  summary.made = true;

  const products = `${base}/api/merchant/stores/${store.slug}/products`;
  const outside = await fetch(products, { headers: { authorization: `Bearer ${secret}` } });
  assert.equal(outside.status, 200, "the key works from outside the browser");
  summary.works = true;

  await page.reload();
  await page.getByTestId("api-keys").waitFor();
  await page.getByText("برنامج المخزن").waitFor();
  assert.equal(await page.getByTestId("api-key-secret").count(), 0, "shown once only");
  assert.equal(await page.getByText(secret).count(), 0);

  await page.getByRole("button", { name: "ألغِ" }).click();
  await page.getByTestId("confirm-accept").click(); // the app's own dialog
  await page.getByText("ملغى").waitFor();
  const after = await fetch(products, { headers: { authorization: `Bearer ${secret}` } });
  assert.equal(after.status, 401, "revoked");
  summary.revoked = true;

  assert.deepEqual(opened.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "api-keys-browser", ok: true, summary }, null, 2));
} finally {
  await browser?.close();
  await prisma.$disconnect();
  await killTree(web);
}
