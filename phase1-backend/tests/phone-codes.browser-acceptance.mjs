/**
 * ق-515 on a phone — a shopper confirms his number once, and his order goes.
 *
 *   1. A guest's first order asks for the code: he mends his number, asks for it by WhatsApp, a
 *      wrong try says how many are left, and the right code sends the order he had written.
 *   2. The same phone orders again and is asked nothing.
 *   3. The product page's own form: a number with no WhatsApp is offered the message; one no
 *      message reaches is not held up, and his order goes without a code.
 *   4. The merchant reads which number is confirmed, in the list and on the order.
 *   5. The owner of a number opens the link: «ليس لي» tells the store, «لي» confirms by a code.
 *   6. The market asks once, for his account's own number.
 *
 * Run: pnpm phone-codes:browser
 */
import assert from "node:assert/strict";
import {
  merchantWithStore,
  phoneBrowser,
  signInMerchantOnPage,
} from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { codesFrom, PHONE_CODES } from "./helpers/fake-codes.mjs";
import { pictureIn } from "./helpers/market-fields.mjs";
import { signInThroughUi } from "./helpers/market-shopper.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `code${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-5);
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3371, dbUrl, ...PHONE_CODES });
const codeTo = codesFrom(web);
const shop = `${base}/store/${runId}`;
const SHOTS = process.env.SHOTS;
/** «10» is reached by both ways; «98» has no WhatsApp, «99» nothing (the test sender). */
const number = (n, ends = "10") => `07${n}${digits}${ends}`;
const e164 = (local) => `+964${local.slice(1)}`;
const arabic = (code) => code.replace(/\d/g, (digit) => "٠١٢٣٤٥٦٧٨٩"[Number(digit)]);
const shot = (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const { store, email, password } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  const inStore = { storeId: store.id };
  await prisma.store.update({
    where: { id: store.id },
    data: { marketStatus: "listed", marketStatusAt: new Date(), marketListedAt: new Date() },
  });
  await prisma.deliveryRate.create({
    data: { ...inStore, governorate: "Baghdad", amountIqd: 5000, isEnabled: true },
  });
  const lamp = await prisma.product.create({
    data: {
      ...inStore,
      images: pictureIn(store.id),
      sku: "PC-1",
      name: "مصباح مكتب",
      priceIqd: 20000,
      stockQuantity: 50,
    },
  });
  const opened = await phoneBrowser();
  browser = opened.browser;
  const orderOf = (customerName) =>
    prisma.storeOrder.findFirstOrThrow({
      where: { ...inStore, customerName },
      include: { phoneCheck: true },
    });
  const step = (page, name) => page.getByTestId(`phone-code-${name}`);
  const press = async (page) => {
    await page.getByTestId("checkout-submit").click();
    await page.getByTestId("order-review-confirm").click();
  };
  const atCheckout = async (page) => {
    const added = await page.request.post(`${base}/api/store/${runId}/cart/items`, {
      headers: { origin: base },
      data: { productId: lamp.id, quantity: 1 },
    });
    assert.equal(added.status(), 200, await added.text());
    await page.goto(`${shop}/checkout`);
  };

  // ── 1. his first order ───────────────────────────────────────────────────
  const zainab = await opened.phone("zainab");
  const hers = number(70);
  await atCheckout(zainab);
  await zainab.getByTestId("guest-name").fill("زينب كاظم");
  await zainab.getByTestId("guest-phone").fill(number(71));
  await zainab.getByTestId("checkout-governorate").selectOption("Baghdad");
  await zainab.getByLabel("المدينة").fill("بغداد");
  await zainab.getByLabel("العنوان التفصيلي").fill("حي الجامعة، دار ١٢");
  await press(zainab);
  await step(zainab, "phone").waitFor();
  await shot(zainab, "code-ask");
  assert.equal(await prisma.storeOrder.count({ where: inStore }), 0, "it waits for the code");
  await step(zainab, "phone").fill(hers); // she had typed another's
  await step(zainab, "send-whatsapp").click();
  await step(zainab, "digits").waitFor();
  const { code, body } = await codeTo(e164(hers));
  assert.ok(body.startsWith(`متجر ${runId}: رمزك هو ${code}.`), body);
  await step(zainab, "wait").getByText("لم يصلك؟ تقدر تطلب رمزاً جديداً بعد").waitFor();
  assert.equal(await step(zainab, "send-whatsapp").count(), 0, "not again before its wait");
  await step(zainab, "digits").fill("12");
  await step(zainab, "confirm").click();
  await step(zainab, "error").getByText("اكتب الأرقام الستة.").waitFor();
  const wrong = String((Number(code) + 1) % 1_000_000).padStart(6, "0");
  await step(zainab, "digits").fill(wrong);
  await step(zainab, "confirm").click();
  await step(zainab, "error").getByText("الرمز غير صحيح. بقيت لك ٤ محاولات.").waitFor();
  await shot(zainab, "code-wrong");
  assert.equal(
    await zainab.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true
  );
  await step(zainab, "digits").fill(arabic(code));
  await step(zainab, "confirm").click();
  await zainab.waitForURL(/\/account\/orders\/[0-9a-f-]{36}$/);
  const first = await orderOf("زينب كاظم");
  assert.equal(first.phoneCheck.result, "confirmed");

  // ── 2. the same phone again ──────────────────────────────────────────────
  await atCheckout(zainab);
  await zainab.getByText("مصباح مكتب").first().waitFor();
  await press(zainab);
  await zainab.waitForURL(
    (url) => /\/account\/orders\/[0-9a-f-]{36}$/.test(url.pathname) && !url.href.includes(first.id)
  );
  assert.equal(await prisma.storeOrder.count({ where: inStore }), 2);

  // ── 3. the product page's own form ───────────────────────────────────────
  const landing = async (who, name, phone) => {
    const page = await opened.phone(who);
    await page.goto(`${shop}/products/${lamp.id}`);
    await page.getByTestId("landing-form").waitFor();
    await page.getByTestId("landing-fullName").fill(name);
    await page.getByTestId("landing-phone").fill(phone);
    await page.getByTestId("landing-governorate").selectOption("Baghdad");
    await page.getByTestId("landing-city").fill("بغداد");
    await page.getByTestId("landing-fullAddress").fill("حي الجامعة");
    await page.getByTestId("landing-submit").click();
    await page.getByTestId("order-review-confirm").click();
    await step(page, "send-whatsapp").click();
    await page.getByText("لم تصل رسالة الواتساب إلى هذا الرقم.").waitFor();
    assert.equal(await step(page, "send-whatsapp").count(), 0);
    return page;
  };
  const noWhatsapp = await landing("no-whatsapp", "سعد علي", number(72, "98"));
  await step(noWhatsapp, "send-sms").click();
  await step(noWhatsapp, "digits").fill((await codeTo(e164(number(72, "98")))).code);
  await step(noWhatsapp, "confirm").click();
  await noWhatsapp.waitForURL(/\/account\/orders\//);
  assert.equal((await orderOf("سعد علي")).phoneCheck.result, "confirmed");
  const unreached = await landing("unreached", "حسن جابر", number(73, "99"));
  await step(unreached, "send-sms").click();
  await unreached.waitForURL(/\/account\/orders\//);
  const his = await orderOf("حسن جابر");
  assert.equal(his.phoneCheck.result, "unconfirmed");

  // ── 4. the merchant ──────────────────────────────────────────────────────
  const merchant = await opened.phone("merchant");
  await signInMerchantOnPage(merchant, base, email, password);
  const at = `/api/merchant/stores/${runId}/orders`;
  await merchant.goto(`${base}/merchant/stores/${runId}/dashboard/orders`);
  const row = (order) =>
    merchant.getByTestId("order-row").filter({ hasText: `${order.orderNumber}` });
  await row(his).getByText("رقم غير مؤكد", { exact: true }).waitFor();
  await row(first).getByText("رقم مؤكد", { exact: true }).waitFor();
  await shot(merchant, "code-list");
  await row(his).getByRole("button").first().click();
  await merchant.getByText("اتصل بالزبون قبل التجهيز، أو أضف رصيداً ليعود الرمز.").waitFor();
  await shot(merchant, "code-order");
  const texts = (await (await merchant.request.get(`${base}${at}/${his.id}/whatsapp`)).json())
    .templates;
  const link = texts[0].body.match(/https?:\S+\/number\?t=\S+/)[0];

  // ── 5. the number's owner ────────────────────────────────────────────────
  const owner = await opened.phone("owner");
  await owner.goto(link);
  await owner.getByText("طلب باسم رقمك").waitFor();
  await owner.getByText(number(73, "99")).waitFor();
  await owner.getByText(his.orderNumber, { exact: true }).waitFor();
  await shot(owner, "code-owner");
  await owner.getByTestId("number-owner-not-mine").click();
  await owner.getByText("شكراً، أخبرنا المتجر").waitFor();
  await shot(owner, "code-owner-said");
  await merchant.reload();
  await merchant.getByText("صاحب الرقم يقول: ليس لي").first().waitFor();
  await merchant.getByText("لا تجهّز الطلب قبل أن تتصل.").waitFor();
  await merchant.getByText("فلا رسائل إليه عن هذا الطلب").waitFor();

  // The same link, for a number that is reached now: «لي» asks for the code.
  await prisma.orderPhoneCheck.update({ where: { orderId: his.id }, data: { disputedAt: null } });
  const phone = e164(number(74));
  await prisma.customer.update({
    where: { id: his.customerId },
    data: { phone, phoneNormalized: phone },
  });
  await owner.reload();
  await owner.getByTestId("number-owner-mine").click();
  await step(owner, "send-sms").click();
  await step(owner, "digits").fill((await codeTo(phone)).code);
  await step(owner, "confirm").click();
  await owner.getByText("شكراً، رقمك مؤكّد").waitFor();
  assert.equal((await orderOf("حسن جابر")).phoneCheck.result, "confirmed");
  await owner.goto(`${shop}/number?t=nothing`);
  await owner.getByRole("alert").waitFor();

  // ── 6. the market ────────────────────────────────────────────────────────
  const sara = await opened.phone("sara");
  await sara.goto(`${base}/market/account`);
  const shopper = await signInThroughUi(sara, prisma, number(75), { confirmed: false });
  await sara.getByTestId("market-account-name").waitFor();
  assert.equal(await sara.getByTestId("market-email-confirm-banner").count(), 0, "no email asked");
  const district = await prisma.district.findFirstOrThrow({ where: { governorateKey: "Baghdad" } });
  await prisma.shopperAddress.create({
    data: {
      ...{ shopperId: shopper.id, label: "البيت", recipientName: "سارة" },
      ...{ phoneNormalized: shopper.phoneNormalized, phoneVerifiedAt: new Date() },
      ...{ governorateKey: "Baghdad", districtId: district.id, addressLine: "شارع ٢٠" },
      isDefault: true,
    },
  });
  const buy = async () => {
    await sara.goto(`${base}/market/p/${lamp.id}`);
    await sara.getByTestId("market-product-add").click();
    await sara.getByTestId("market-product-added").waitFor();
    await sara.goto(`${base}/market/checkout/${runId}`);
    await sara.getByTestId("market-checkout-place").click();
  };
  await buy();
  await step(sara, "send-whatsapp").click();
  await step(sara, "digits").waitFor();
  await shot(sara, "code-market");
  const market = await codeTo(shopper.phoneNormalized);
  assert.ok(market.body.startsWith("كودك ماركت: رمزك هو "), market.body);
  await step(sara, "digits").fill(market.code);
  await step(sara, "confirm").click();
  await sara.getByTestId("market-order-placed").waitFor();
  await buy();
  await sara.getByTestId("market-order-placed").waitFor();
  const bought = await prisma.storeOrder.findMany({
    where: { ...inStore, customer: { shopperId: shopper.id } },
    select: { phoneCheck: { select: { result: true } } },
  });
  assert.deepEqual(
    bought.map((order) => order.phoneCheck.result),
    ["confirmed", "confirmed"]
  );

  assert.deepEqual(opened.errors, []);
  console.log("phone-codes browser acceptance passed");
} finally {
  await browser?.close();
  killTree(web);
  await prisma.$disconnect();
}
