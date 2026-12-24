/**
 * Phase 33 (ق-281) in a real browser, on a phone:
 *
 *   the merchant's draft has a «رابط معاينة» button; the link it shows opens, on someone else's
 *   phone with no session, the product inside the store's frame — a banner says it is not public,
 *   and there is nothing to buy. The product's public page still does not exist. When the day
 *   is over the link says it died; once the product is published, a link leads to its real page.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { phoneBrowser, signInMerchantOnPage } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";
import { merchantWithListedStore } from "./helpers/market-store.mjs";

const runId = `pprevui${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");
const { web, base } = startWebServer({ port: 3306, dbUrl });

let browser;
const storeIds = [];
try {
  await waitUntilUp(`${base}/api/health`);
  const password = "PreviewLinkUi!2026";
  const {
    email: merchantEmail,
    store,
    product,
  } = await merchantWithListedStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+96478${digits}5`.slice(0, 14),
    password,
  });
  storeIds.push(store.id);
  // The merchant's product, as it would be straight after «إضافة»: a draft (ق-280).
  await prisma.$executeRaw`
    UPDATE products SET is_active = false, published_at = NULL WHERE id = ${product.id}::uuid`;

  const session = await phoneBrowser();
  browser = session.browser;
  const { errors, phone } = session;

  const merchant = await phone("merchant");
  await signInMerchantOnPage(merchant, base, merchantEmail, password);
  const mintLink = async () => {
    await merchant.goto(`${base}/merchant/stores/${store.slug}/dashboard/products`);
    await merchant.getByTestId(`product-preview-${product.sku}`).click();
    const field = merchant.getByTestId(`product-preview-url-${product.sku}`);
    await field.waitFor();
    return field.inputValue();
  };
  const link = await mintLink();
  const prefix = `${base}/store/${store.slug}/preview/`;
  assert.ok(link.startsWith(prefix) && link.length - prefix.length >= 40, `a full link: ${link}`);

  const friend = await phone("friend");
  await friend.goto(link);
  await friend.getByTestId("preview-banner").waitFor();
  assert.match(await friend.getByTestId("preview-banner").innerText(), /لم يُنشر بعد/);
  assert.equal(await friend.getByTestId("preview-name").innerText(), product.name);
  await friend.getByTestId("preview-no-buy").waitFor();
  assert.equal(
    await friend.getByRole("button", { name: /أضف إلى السلة/ }).count(),
    0,
    "nothing to buy"
  );
  await friend.goto(`${base}/store/${store.slug}/products/${product.id}`);
  await friend.getByText("هذا المنتج غير متاح").waitFor();
  assert.equal(await friend.getByTestId("product-availability").count(), 0, "no public page");

  await prisma.$executeRaw`
    UPDATE product_preview_links
       SET created_at = now() - interval '25 hours', expires_at = now() - interval '1 hour'
     WHERE product_id = ${product.id}::uuid`;
  await friend.goto(link);
  await friend
    .getByRole("alert")
    .getByText(/انتهت صلاحيّة رابط المعاينة/)
    .waitFor();

  const fresh = await mintLink();
  await prisma.$executeRaw`UPDATE products SET is_active = true WHERE id = ${product.id}::uuid`;
  await friend.goto(fresh);
  await friend.waitForURL(`${base}/store/${store.slug}/products/${product.id}`);
  await friend.getByTestId("product-availability").waitFor();

  assert.deepEqual(errors, [], "no script errors on either phone");
  console.log(JSON.stringify({ suite: "product-preview-browser", ok: true }));
} finally {
  await browser?.close();
  await prisma.store
    .updateMany({ where: { id: { in: storeIds } }, data: { marketStatus: "unlisted" } })
    .catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
}
