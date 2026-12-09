/**
 * ق-286 in a real browser, on a phone: a new store starts hidden from search engines.
 * The merchant opens «واجهة المتجر», finds the switch off, turns it on, and the store's
 * page stops telling crawlers `noindex`.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { phoneBrowser, signInMerchantOnPage } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";
import { merchantWithListedStore } from "./helpers/market-store.mjs";

const runId = `seoidx${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3306, dbUrl });

let browser;
const storeIds = [];
try {
  await waitUntilUp(`${base}/api/health`);
  const password = "SearchIndex!2026";
  const { email, store } = await merchantWithListedStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+96478${digits}6`.slice(0, 14),
    password,
  });
  storeIds.push(store.id);
  const noindex = async () =>
    (await (await fetch(`${base}/store/${store.slug}`)).text()).includes(
      '<meta name="robots" content="noindex" />'
    );
  assert.equal(await noindex(), true, "a new store starts hidden from search engines");

  const session = await phoneBrowser();
  browser = session.browser;
  const { errors, phone } = session;
  const merchant = await phone("merchant");
  await signInMerchantOnPage(merchant, base, email, password);
  await merchant.goto(`${base}/merchant/stores/${store.slug}/dashboard/settings/storefront`);
  const card = merchant.getByTestId("storefront-search-indexing");
  const toggle = card.getByRole("switch", { name: "إظهار متجري في نتائج البحث (Google)" });
  await toggle.waitFor();
  assert.equal(await toggle.getAttribute("aria-checked"), "false", "the switch starts off");
  await card.getByText("متجري مخفيّ عن نتائج البحث").waitFor();
  await toggle.click();
  // ق-285: the confirmation is a toast, not a line on the card.
  await merchant.getByText("سيظهر متجرك في نتائج البحث").waitFor();
  assert.equal(await toggle.getAttribute("aria-checked"), "true");
  assert.equal(await noindex(), false, "switched on, the page no longer says noindex");

  assert.deepEqual(errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "search-indexing-browser", ok: true }));
} finally {
  await browser?.close();
  await prisma.store
    .updateMany({ where: { id: { in: storeIds } }, data: { marketStatus: "unlisted" } })
    .catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
}
