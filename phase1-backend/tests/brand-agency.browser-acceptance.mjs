/**
 * ق-538 — «وكيل معتمد», in the browser.
 *
 *   1. The merchant sends the paper from under the brand's name, on a phone.
 *   2. The owner meets it among what waits, reads the paper, and refuses it with a reason.
 *   3. The merchant reads the reason there and sends another; the owner accepts it.
 *   4. The shopper sees the stamp on the product's page and beside the chosen brand, in the
 *      store and in the market; and on no product of another brand.
 *
 * Run: pnpm brand-agency:browser
 */
import assert from "node:assert/strict";
import { handsOn, merchantOnPhone, registerOwner, signInPage } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { startMotoBucket, TINY_PNG } from "./helpers/moto-bucket.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";
import { pictureIn } from "./helpers/market-fields.mjs";

const runId = `agcy${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const moto = await startMotoBucket(5240, `codiq-${runId}`);
const env = { CODIQ_ALLOW_OWNER_REGISTRATION: "true" };
const { web, base } = startWebServer({ port: 3402, dbUrl, env });
const paper = { name: "paper.png", mimeType: "image/png", buffer: TINY_PNG };
const inAYear = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);

let browser;
let storeId;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId });
  const { store, page } = opened;
  browser = opened.browser;
  storeId = store.id;
  const listed = { marketStatus: "listed", marketStatusAt: new Date(), marketListedAt: new Date() };
  await prisma.store.update({ where: { id: storeId }, data: listed });
  const sold = async (name) => {
    const brand = await prisma.storeBrand.create({ data: { storeId, name } });
    const product = await prisma.product.create({
      data: {
        images: pictureIn(storeId),
        ...{ storeId, name: `هاتف ${name}`, sku: `${runId}-${name}`, brandId: brand.id },
        ...{ priceIqd: 90000, stockQuantity: 5, isActive: true, publishedAt: new Date() },
      },
    });
    return { brand, product };
  };
  const nour = await sold("نور");
  const plain = await sold("نسيج");
  const sign = { email: `${runId}.owner@codiq.test`, password: "OwnerPass123!Strong" };
  await registerOwner(base, sign.email, sign.password);
  const owner = await signInPage(browser, base, {
    ...{ ...sign, path: "/platform/login", landing: /\/platform\/dashboard/ },
  });
  owner.on("pageerror", (error) => opened.errors.push(`owner: ${error}`));

  // ── 1. ───────────────────────────────────────────────────────────────────
  const screen = `${base}/merchant/stores/${runId}/dashboard/products/brands`;
  const row = page.getByTestId("brand-row-نور");
  const send = async () => {
    await row.getByTestId("agency-open").click();
    await row.getByTestId("agency-image").setInputFiles(paper);
    await row.getByTestId("agency-ends").fill(inAYear);
    const [day, remove] = [row.getByTestId("agency-ends"), row.getByTestId("brand-delete")];
    const [form, buttons] = [await day.boundingBox(), await remove.boundingBox()];
    assert.ok(form.y >= buttons.y + buttons.height, "the form is under the row, not behind it");
    await handsOn(page).shot("agency-form");
    await row.getByTestId("agency-send").click();
    await row.getByText("قيد المراجعة").waitFor();
  };
  await page.goto(screen);
  await send();
  assert.equal(await row.getByTestId("agency-open").count(), 0, "one paper at a time");

  // ── 2. ───────────────────────────────────────────────────────────────────
  await owner.goto(`${base}/platform/dashboard`);
  await owner.getByText("أوراق وكالة تنتظر ردّك").waitFor();
  const desk = `${base}/platform/dashboard/brand-agencies`;
  await owner.goto(desk);
  const card = owner.getByTestId(`agency-${runId}-نور`);
  await card.waitFor();
  const photo = card.getByRole("img");
  await photo.scrollIntoViewIfNeeded();
  await owner.waitForFunction((image) => image.naturalWidth > 0, await photo.elementHandle());
  assert.equal(await card.getByTestId("agency-refuse").isDisabled(), true, "a reason first");
  await handsOn(owner).shot("agency-desk");
  await card.getByTestId("agency-note").fill("الختم غير ظاهر.");
  await card.getByTestId("agency-refuse").click();
  await card.waitFor({ state: "detached" });

  // ── 3. ───────────────────────────────────────────────────────────────────
  await page.reload();
  await row.getByText("الختم غير ظاهر.").waitFor();
  await handsOn(page).shot("agency-refused");
  await send();
  await owner.reload();
  await card.getByTestId("agency-approve").click();
  await card.waitFor({ state: "detached" });
  await owner.getByTestId("agency-filter-approved").click();
  await card.getByText("تظهر حتى").waitFor();
  await page.reload();
  await row.getByText("شارة «وكيل معتمد» ظاهرة حتى").waitFor();

  // ── 4. ───────────────────────────────────────────────────────────────────
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const shop = await phone.newPage();
  const stamp = shop.getByTestId("agency-badge");
  for (const path of [
    `/store/${runId}/products/${nour.product.id}`,
    `/store/${runId}/products?brandId=${nour.brand.id}`,
    `/market/p/${nour.product.id}`,
  ]) {
    await shop.goto(`${base}${path}`);
    await stamp.waitFor();
    assert.match(await stamp.innerText(), /وكيل معتمد لعلامة نور/, path);
    const wide = await shop.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(wide <= 0, `${path}: ${wide}px wider than the phone`);
    await handsOn(shop).shot(`agency${path.split("?")[0].split("/").slice(0, 4).join("-")}`);
  }
  await shop.goto(`${base}/store/${runId}/products/${plain.product.id}`);
  await shop.getByTestId("product-price").waitFor();
  assert.equal(await stamp.count(), 0, "for one brand, not for the store");
  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "brand-agency-browser", ok: true }));
} finally {
  const unlisted = { marketStatus: "unlisted", marketStatusAt: new Date() };
  if (storeId) await prisma.store.update({ where: { id: storeId }, data: unlisted });
  await browser?.close();
  killTree(web);
  moto.stop();
  await prisma.$disconnect();
}
