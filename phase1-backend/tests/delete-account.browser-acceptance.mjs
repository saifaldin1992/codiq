/**
 * ق-420 in a real browser, on a phone — «حذف حسابي».
 *
 *   market: under «بياناتي» — what goes and what stays, the password, one last question that can
 *   be answered «no»; a wrong password is said beside the form; then the account is gone, he is at
 *   the sign-in form, and signing in again is refused.
 *   store: a store's customer finds the same card on «تفضيلاتي» and lands on the store's front.
 *   guest: who bought without a password is not asked for one, and an order still on its way is
 *   the reason he reads.
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { merchantWithStore, phoneBrowser } from "./helpers/browser-session.mjs";
import { SHOPPER_TEST_PASSWORD, signInThroughUi } from "./helpers/market-shopper.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `delui${Date.now().toString(36)}`;
const phone = `077${String(Date.now()).slice(-8)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3319, dbUrl });

/** Fills the card, answers the last question, and says what the card showed if it refused. */
async function askToDelete(page, { password, answer = "confirm-accept" }) {
  const card = page.getByTestId("delete-account");
  await card.waitFor();
  const open = card.getByTestId("delete-account-open");
  if (await open.isVisible()) await open.click();
  const field = card.getByTestId("delete-account-password");
  if (password) await field.fill(password);
  else assert.equal(await field.count(), 0, "nobody without a password is asked for one");
  await card.getByTestId("delete-account-submit").click();
  await page.getByTestId("confirm-dialog").waitFor();
  await page.getByTestId(answer).click();
  await page.getByTestId("confirm-dialog").waitFor({ state: "detached" });
  return card.getByTestId("delete-account-failure");
}

/** The page's own fetch, with its cookies. */
async function send(page, path, data, headers = {}) {
  const response = await page.context().request.fetch(`${base}/api${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base, ...headers },
    data,
  });
  assert.ok(response.ok(), `${path}: ${await response.text()}`);
  return response.json();
}

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await phoneBrowser();
  browser = opened.browser;

  // ── market ───────────────────────────────────────────────────────────────
  const page = await opened.phone("shopper");
  await page.goto(`${base}/market/account`);
  const shopper = await signInThroughUi(page, prisma, phone);
  await page.getByTestId("market-account-name").waitFor();
  await page.goto(`${base}/market/account/info`);
  await askToDelete(page, { password: SHOPPER_TEST_PASSWORD, answer: "confirm-cancel" });
  const still = await prisma.shopper.findUniqueOrThrow({ where: { id: shopper.id } });
  assert.equal(still.erasedAt, null, "«no» deletes nothing");
  const failure = await askToDelete(page, { password: "NotMine!2026" });
  await failure.getByText("كلمة المرور").waitFor();
  await askToDelete(page, { password: SHOPPER_TEST_PASSWORD });
  await page.getByText("حُذف حسابك.").waitFor();
  await page.getByTestId("market-sign-in-phone").waitFor();
  const gone = await prisma.shopper.findUniqueOrThrow({ where: { id: shopper.id } });
  assert.ok(gone.erasedAt && gone.phoneNormalized === null);
  await page.getByTestId("market-sign-in-phone").fill(phone);
  await page.getByTestId("market-sign-in-password").fill(SHOPPER_TEST_PASSWORD);
  await page.getByTestId("market-sign-in-submit").click();
  await page.getByRole("alert").first().waitFor();

  // ── a store's customer ───────────────────────────────────────────────────
  const { store } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now() + 7).slice(-9)}`,
  });
  const front = await opened.phone("customer");
  const password = "FrontCustomerPass2026!";
  const email = `${runId}.customer@codiq.test`;
  await send(front, `/store/${store.slug}/account/register`, {
    phone: `+9647${String(Date.now()).slice(-9)}`,
    email,
    password,
    fullName: "زبون الواجهة",
  });
  await front.goto(`${base}/store/${store.slug}/account/preferences`);
  await askToDelete(front, { password });
  await front.waitForURL(`${base}/store/${store.slug}`);
  await front.getByText("حُذف حسابك.").first().waitFor();
  assert.equal(await prisma.customer.count({ where: { storeId: store.id, email } }), 0);

  // ── a guest with an order on its way ─────────────────────────────────────
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const product = await prisma.product.create({
    data: { storeId: store.id, sku: runId, name: "قميص", priceIqd: 9000, stockQuantity: 5 },
  });
  const guest = await opened.phone("guest");
  const at = `/store/${store.slug}`;
  const { cart } = await send(guest, `${at}/cart/items`, { productId: product.id, quantity: 1 });
  const phoneContact = `0790${String(Date.now()).slice(-7)}`;
  const address = {
    recipientName: "ضيف",
    fullAddress: "شارع ١٤",
    city: "بغداد",
    governorate: "Baghdad",
    phoneContact,
  };
  const bought = { cartVersion: cart.version, fullName: "ضيف", phone: phoneContact, address };
  await send(
    guest,
    `${at}/checkout/guest`,
    { ...bought, paymentMethodCode: "cod" },
    { "idempotency-key": `${runId}-guest-checkout-key` }
  );
  await guest.goto(`${base}${at}/account/preferences`);
  const refused = await askToDelete(guest, {});
  await refused.getByText("عندك طلب لم يكتمل بعد").waitFor();
  assert.equal(await prisma.customer.count({ where: { storeId: store.id, isGuest: true } }), 1);

  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ phase: "delete-account-browser", status: "passed" }));
} finally {
  await browser?.close();
  killTree(web);
  await prisma.$disconnect();
}
