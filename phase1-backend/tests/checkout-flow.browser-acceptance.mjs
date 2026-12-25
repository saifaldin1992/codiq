/**
 * ق-464, ق-465 on a phone — a shopper orders, and nothing surprises him.
 *
 *   1. A guest is asked five things. The governorates did not arrive: the page says that and
 *      tries again, never «لا يوصّل»; what he typed stays.
 *   2. The price moved: he is shown was and now, in view, and the next press orders — with his
 *      whole name on the order and on the receipt.
 *   3. A refused order leaves the cart as it was, and him a guest.
 *   4. Someone else receives it: two more fields, only when asked for.
 *   5. Signed in with no address on file: one press, and the address is kept.
 *   6. The order form of a new store: a fee that moved is shown before he pays it, with his
 *      words still in the fields; an answer lost on the way is one order, whatever he edits.
 *   7. ق-469, ق-470: he follows it by its short number, typed in his own digits, and the place
 *      he named is on the label the merchant prints.
 *
 * ق-505: every order is reviewed first — who, where, how much — and only the review sends it.
 *
 * Run: pnpm checkout-flow:browser
 */
import assert from "node:assert/strict";
import {
  merchantWithStore,
  phoneBrowser,
  signInMerchantOnPage,
} from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `buy${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3363, dbUrl });
const shop = `${base}/store/${runId}`;
const api = `${base}/api/store/${runId}`;
const NAME = "عبد الرحمن محمد جاسم العبيدي";
const STREET = "حي الجامعة، زقاق ٤، دار ١٢";
const LANDMARK = "مقابل جامع الرحمن";

const iqd = (amount) => new Intl.NumberFormat("ar-IQ").format(amount);
const required = (form) =>
  form.locator("input[required], select[required], textarea[required]").count();
const inView = (locator) =>
  locator.evaluate((node) => {
    const { top, bottom } = node.getBoundingClientRect();
    return top >= 0 && bottom <= window.innerHeight;
  });

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const { store, email, password } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  const inStore = { storeId: store.id };
  const rate = (amountIqd) =>
    prisma.deliveryRate.upsert({
      where: { storeId_governorate: { ...inStore, governorate: "Baghdad" } },
      create: { ...inStore, governorate: "Baghdad", amountIqd, isEnabled: true },
      update: { amountIqd },
    });
  await rate(5000);
  const product = async (sku, name, priceIqd) =>
    prisma.product.create({ data: { ...inStore, sku, name, priceIqd, stockQuantity: 20 } });
  const change = ({ id }, data) =>
    prisma.$transaction([
      prisma.product.update({ where: { id }, data }),
      prisma.productVariant.updateMany({ where: { productId: id }, data }),
    ]);
  const lamp = await product("BUY-1", "مصباح مكتب", 20000);
  const clock = await product("BUY-2", "ساعة حائط", 9000);
  const orderOf = (customerName) =>
    prisma.storeOrder.findFirstOrThrow({ where: { ...inStore, customerName } });

  const opened = await phoneBrowser();
  browser = opened.browser;
  /** A phone with these products in its cart, on the checkout page. */
  const shopper = async (who, items) => {
    const page = await opened.phone(who);
    for (const [{ id: productId }, quantity] of items) {
      const added = await page.request.post(`${api}/cart/items`, {
        headers: { origin: base },
        data: { productId, quantity },
      });
      assert.equal(added.status(), 200, await added.text());
    }
    return page;
  };
  const cartItems = async (page) => (await (await page.request.get(`${api}/cart`)).json()).cart;
  const submit = (page) => page.getByTestId("checkout-submit");
  /** Presses «تأكيد الطلب», and says yes on the review it opens. */
  const order = async (page, button = submit(page)) => {
    await button.click();
    await page.getByTestId("order-review-confirm").click();
  };
  const typeAddress = async (page) => {
    await page.getByTestId("checkout-governorate").selectOption("Baghdad");
    await page.getByLabel("المدينة").fill("بغداد");
    await page.getByLabel("العنوان التفصيلي").fill(STREET);
  };

  // ── 1. five fields, and governorates that did not arrive ─────────────────
  const guest = await shopper("guest", [[lamp, 2]]);
  await guest.route("**/delivery-areas", (route) => route.abort());
  await guest.goto(`${shop}/checkout`);
  await guest.getByTestId("guest-name").fill(NAME);
  await guest.getByTestId("guest-phone").fill(`0771${digits}`);
  await guest.getByTestId("areas-failed").waitFor();
  const words = await guest.locator("main").innerText();
  assert.doesNotMatch(words, /لا يوصّل|لم يفتح التوصيل/, "a lost connection is not «no delivery»");
  await guest.unroute("**/delivery-areas");
  await guest.getByTestId("areas-failed").getByRole("button").click();
  await guest.locator('[data-testid="checkout-governorate"] option[value="Baghdad"]').waitFor({
    state: "attached",
  });
  assert.equal(await guest.getByTestId("areas-failed").count(), 0);
  assert.equal(await guest.getByTestId("guest-name").inputValue(), NAME, "his words stayed");
  assert.equal(await required(guest.locator("form")), 5, "five things are asked of a guest");
  assert.deepEqual(
    await guest
      .locator("form input[required], form select[required]")
      .evaluateAll((fields) => fields.map((field) => field.getAttribute("autocomplete"))),
    ["name", "tel", "address-level1", "address-level2", "street-address"],
    "…and the phone may fill all of them"
  );

  // ── 2. the price moved ───────────────────────────────────────────────────
  await typeAddress(guest);
  await submit(guest).getByText("تأكيد الطلب").waitFor();
  await guest.getByText(iqd(45000)).first().waitFor();
  // ق-505: nothing is sent by the first press; the review names him, the place and the sum.
  await submit(guest).click();
  const review = guest.getByTestId("order-review");
  for (const said of [NAME, STREET, "مصباح مكتب", iqd(45000), "الدفع عند الاستلام"])
    await review.getByText(said).first().waitFor();
  assert.equal(await prisma.storeOrder.count({ where: inStore }), 0, "a look is not an order");
  await guest.getByTestId("order-review-edit").click();
  await review.waitFor({ state: "detached" });
  assert.equal(await guest.getByLabel("العنوان التفصيلي").inputValue(), STREET, "still there");
  await change(lamp, { priceIqd: 22000 });
  await order(guest);
  const alert = guest.getByTestId("checkout-price-moved");
  await alert.waitFor();
  const line = guest.getByTestId("checkout-refused-lines");
  await line.getByText("مصباح مكتب").waitFor();
  const [was, now] = [iqd(20000), iqd(22000)];
  assert.ok((await line.innerText()).includes(was), "what it was");
  assert.ok((await line.innerText()).includes(now), "what it is");
  await guest.waitForFunction(() => {
    const node = document.querySelector('[data-testid="checkout-price-moved"]');
    const { top, bottom } = node.getBoundingClientRect();
    return top >= 0 && bottom <= window.innerHeight;
  });
  assert.ok(await inView(alert), "the news is on the screen, not a scroll above it");
  await guest.getByText(iqd(49000)).first().waitFor();
  assert.equal(await prisma.storeOrder.count({ where: inStore }), 0, "nothing was charged yet");
  await order(guest);
  await guest.waitForURL(/\/account\/orders\/[0-9a-f-]{36}$/);
  assert.equal((await orderOf(NAME)).totalIqd, 49000);
  await guest.getByTestId("customer-invoice-open").click();
  const receipt = guest.getByRole("dialog");
  await receipt.getByText(NAME).waitFor(); // the whole name, on the receipt
  assert.doesNotMatch(await receipt.innerText(), /Baghdad/, "…and the place in Arabic");

  // ── 3. a refusal keeps the cart ──────────────────────────────────────────
  const refused = await shopper("refused", [
    [clock, 5],
    [lamp, 1],
  ]);
  await refused.goto(`${shop}/checkout`);
  await refused.getByTestId("guest-name").fill("زبون السلة الباقية");
  await refused.getByTestId("guest-phone").fill(`0772${digits}`);
  await typeAddress(refused);
  await change(clock, { stockQuantity: 2 });
  await order(refused);
  await refused.getByTestId("checkout-refused-lines").getByText("ساعة حائط").waitFor();
  assert.deepEqual(
    (await cartItems(refused)).items.map((item) => item.quantity).sort(),
    [1, 5],
    "both lines are where he left them"
  );
  await refused.goto(`${shop}/cart`);
  await refused.getByText("ساعة حائط").first().waitFor();
  await refused.goto(`${shop}/checkout`);
  await refused.getByTestId("guest-checkout").waitFor(); // still a guest, not half an account
  await change(clock, { stockQuantity: 20 });

  // ── 4. someone else receives it ──────────────────────────────────────────
  await refused.getByTestId("guest-name").fill("زبون السلة الباقية");
  await refused.getByTestId("guest-phone").fill(`0772${digits}`);
  await typeAddress(refused);
  await refused.getByTestId("other-recipient").check();
  assert.equal(await required(refused.locator("form")), 7);
  await refused.getByLabel("اسم المستلم").fill("والدة الزبون");
  await refused.getByLabel("هاتف المستلم").fill(`0773${digits}`);
  await order(refused);
  await refused.waitForURL(/\/account\/orders\/[0-9a-f-]{36}$/);
  const gift = await orderOf("والدة الزبون");
  assert.equal(gift.recipientPhone, `+964773${digits}`);

  // ── 5. signed in, no address on file ─────────────────────────────────────
  const member = await opened.phone("member");
  const registered = await member.request.post(`${api}/account/register`, {
    headers: { origin: base },
    data: { fullName: "سارة علي حسن", phone: `0774${digits}`, password: "CheckoutFlow!2026" },
  });
  assert.equal(registered.status(), 201, await registered.text());
  const filled = await member.request.post(`${api}/cart/items`, {
    headers: { origin: base },
    data: { productId: clock.id, quantity: 1 },
  });
  assert.equal(filled.status(), 200, await filled.text());
  await member.goto(`${shop}/checkout`);
  await member.getByLabel("اسم المستلم").waitFor();
  assert.equal(await member.getByLabel("اسم المستلم").inputValue(), "سارة علي حسن");
  await typeAddress(member);
  await member.getByText(iqd(14000)).first().waitFor();
  await order(member);
  await member.waitForURL(/\/account\/orders\/[0-9a-f-]{36}$/);
  const hers = await orderOf("سارة علي حسن");
  assert.equal(hers.totalIqd, 14000, "one press, one order");
  assert.deepEqual(
    await prisma.customerAddress.findMany({
      where: { ...inStore, customerId: hers.customerId },
      select: { fullAddress: true, isDefault: true },
    }),
    [{ fullAddress: STREET, isDefault: true }]
  );

  // ── 6. the order form on the product page ────────────────────────────────
  const visitor = await opened.phone("visitor");
  await visitor.goto(`${shop}/products/${clock.id}`);
  const form = visitor.getByTestId("landing-form");
  await form.waitFor();
  assert.equal(await required(form), 5);
  const name = visitor.getByTestId("landing-fullName");
  const total = visitor.getByTestId("landing-total");
  await name.fill("علي كريم");
  await visitor.getByTestId("landing-phone").fill(`0775${digits}`);
  await visitor.getByTestId("landing-governorate").selectOption("Baghdad");
  await visitor.getByTestId("landing-city").fill("بغداد");
  await visitor.getByTestId("landing-fullAddress").fill(STREET);
  await visitor.getByTestId("landing-landmark").fill(LANDMARK);
  await total.getByText(iqd(14000)).waitFor();
  await rate(6500);
  await order(visitor, visitor.getByTestId("landing-submit"));
  const said = form.getByRole("alert");
  await said.getByText(iqd(15500)).waitFor();
  assert.ok((await said.innerText()).includes(iqd(14000)), "what it was, beside what it is");
  await total.getByText(iqd(15500)).waitFor();
  await visitor.getByTestId("landing-fee").getByText(iqd(6500)).waitFor();
  assert.equal(await name.inputValue(), "علي كريم", "his words are still there");
  assert.equal(
    await prisma.storeOrder.count({ where: { ...inStore, customerName: "علي كريم" } }),
    0
  );

  // The order is placed and its answer never arrives; he corrects his name and presses again.
  let lose = true;
  await visitor.route("**/checkout/landing", async (route) => {
    if (!lose) return route.fallback();
    lose = false;
    await route.fetch();
    return route.abort();
  });
  await order(visitor, visitor.getByTestId("landing-submit"));
  await said.getByText("لم يصلنا جواب").waitFor();
  await name.fill("علي كريم حسين");
  await order(visitor, visitor.getByTestId("landing-submit"));
  await visitor.waitForURL(/\/track\?order=/);
  const once = await prisma.storeOrder.findMany({
    where: { ...inStore, customer: { phoneNormalized: `+964775${digits}` } },
  });
  assert.deepEqual(
    once.map((order) => [order.customerName, order.totalIqd]),
    [["علي كريم", 15500]],
    "one order, however many presses"
  );
  await visitor.getByText(once[0].orderNumber).first().waitFor(); // …and he is told which

  // ── 7. his number is short, and the courier reads the place he named ─────
  const { orderNumber } = once[0];
  assert.match(orderNumber, /^10\d\d$/, "a number he can read out");
  const typed = orderNumber.replace(/\d/g, (digit) => "٠١٢٣٤٥٦٧٨٩"[digit]);
  await visitor.goto(`${shop}/track`);
  await visitor.locator("#track-order-number").fill(typed);
  await visitor.locator("#track-phone").fill(`0775${digits}`);
  await visitor.getByTestId("track-submit").click();
  await visitor.getByTestId("track-result").getByText(orderNumber).waitFor();
  const merchant = await opened.phone("merchant");
  await signInMerchantOnPage(merchant, base, email, password);
  await merchant.goto(`${base}/merchant/stores/${runId}/dashboard/orders`);
  await merchant.getByTestId(`order-select-${orderNumber}`).check();
  await merchant.getByTestId("orders-print-label").click();
  await merchant.getByTestId("print-landmark").getByText(LANDMARK).waitFor();

  // A guest who wants more than this one product still has the cart.
  const browsing = await opened.phone("browsing");
  await browsing.goto(`${shop}/products/${lamp.id}`);
  await browsing.getByTestId("landing-add").click();
  await browsing.waitForFunction(
    async (path) => (await (await fetch(path)).json()).cart.items.length === 1,
    `/api/store/${runId}/cart`
  );

  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "checkout-flow browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
