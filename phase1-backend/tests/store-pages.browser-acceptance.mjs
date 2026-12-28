/**
 * ق-483 in a real browser: a shopper walks every page of a store on a phone, and the network goes
 * away under him.
 *
 *   · every page opens with its content, and the tab says «the page — the store»; a slide of the
 *     store's own opens its page in the same visit;
 *   · a product's pictures move under a finger and open enlarged; its price is one on every card;
 *   · a guest's ♥ takes him to sign in and brings him back; the strength of a new password is
 *     drawn under the password;
 *   · with no network, «تحميل المزيد» in the reviews, the catalog, a campaign and his orders says
 *     so and keeps what was already on the screen, and works once the network is back;
 *   · his order says the size, who receives it and where;
 *   · a bundle that stopped half way is finished by the next press, never added twice;
 *   · his choice about the store's offers is kept; the store's own data that did not arrive, or
 *     his account's, is said where it is missing, with another try; a link to no product, or to no
 *     store, says that it is none.
 *
 * Needs `pnpm build` first and a migrated test database.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { phoneBrowser, merchantWithStore } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { completedOrder, stockedShelf } from "./helpers/store-shelf.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `walk${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { createStoreFoundation } = await import("../src/services/store-bootstrap.service.ts");
const { web, base } = startWebServer({ port: 3374, dbUrl });
const PICTURE = Buffer.from(
  "89504e470d0a1a0a0000000d494844520000000200000002080600000072b60d240000000970485973000003e8000003e801b57b526b000000114944415408d763e0d10bfb0fc20c300600322c063d26facb460000000049454e44ae426082",
  "hex"
);
const PASSWORD = "Shopper!Walk2026x";
const SHOTS = process.env.SHOTS;
const MORE = "تحميل المزيد";
const FAILED = "تعذر إتمام العملية"; // what stands in place of a page that did not load

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const { store } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
    openStore: (data) => createStoreFoundation(data), // as signing up does: delivery is open
  });
  const shelf = await stockedShelf(prisma, store.id);
  const { rows, pictured, sale, collection, bundle, category } = shelf;
  await prisma.storeBanner.create({
    data: {
      storeId: store.id,
      objectKey: `${runId}/banner`,
      contentType: "image/png",
      byteSize: 100,
      altText: "شريحة العيد",
      linkUrl: `${base}/store/${store.slug}/products/${pictured.id}`,
    },
  });
  const opened = await phoneBrowser();
  browser = opened.browser;
  const page = await opened.phone("shopper");
  const shot = (name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null);
  const network = (up) => page.context().setOffline(!up);
  await page.route("**/images/**", (route) =>
    route.fulfill({ contentType: "image/png", body: PICTURE })
  );
  const home = `/store/${store.slug}`;
  const alerts = page.locator("main").getByRole("alert");
  const titled = (title) => page.waitForFunction((wanted) => document.title === wanted, title);
  const go = (path) => page.goto(`${base}${home}${path}`);
  /** Counted once the page is still: how many of `rows` it shows. */
  const shown = async (locator, count) => {
    await locator.nth(count - 1).waitFor();
    assert.equal(await locator.count(), count);
  };
  /** «تحميل المزيد» without a network, then with one. */
  async function moreOf(locator, before, after) {
    await shown(locator, before);
    await network(false);
    const button = page.getByRole("button", { name: MORE });
    await button.click();
    await alerts.first().waitFor();
    assert.equal(await locator.count(), before, "what was on the screen stays there");
    await network(true);
    await button.click();
    await shown(locator, after);
    assert.deepEqual(await alerts.allInnerTexts(), [], "the failure goes once the retry worked");
  }

  // ── the front page, and the product ────────────────────────────────────────
  await go("");
  await titled(`${store.name} — متجر إلكتروني في العراق`);
  // A slide that leads into the store opens its page without loading the store again.
  await page.evaluate(() => (window.sameVisit = true));
  await page.getByRole("link", { name: "شريحة العيد" }).first().click();
  await titled(`${pictured.name} — ${store.name}`);
  assert.equal(await page.evaluate(() => window.sameVisit), true, "the same visit");
  await go(`/products/${pictured.id}`);
  await titled(`${pictured.name} — ${store.name}`);
  const strip = page.getByTestId("gallery-strip");
  await strip.waitFor();
  const at = (index) =>
    page.locator(`[data-testid="gallery-strip"][data-shown="${index}"]`).waitFor();
  await at(0);
  const box = await strip.boundingBox();
  const touch = await page.context().newCDPSession(page);
  const finger = (type, x) =>
    touch.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x === undefined ? [] : [{ x, y: box.y + box.height / 2 }],
    });
  // The next picture of an Arabic page is on the left: the finger drags to the right.
  await finger("touchStart", box.x + 30);
  for (let step = 1; step <= 12; step += 1) await finger("touchMove", box.x + 30 + step * 20);
  await finger("touchEnd");
  await at(1);
  await page.getByRole("button", { name: "الصورة 3", exact: true }).click();
  await at(2);
  await page.getByRole("button", { name: "كبّر الصورة 3" }).click();
  const viewer = page.getByTestId("image-viewer");
  const close = page.getByTestId("image-viewer-picture");
  await close.click();
  await page.locator('[data-testid="image-viewer-picture"][data-zoomed="true"]').waitFor();
  await shot("viewer");
  const wide = await close.evaluate((image) => image.getBoundingClientRect().width);
  assert.ok(wide > page.viewportSize().width * 2, `enlarged: ${wide}`);
  await viewer.getByRole("button", { name: "الصورة التالية" }).click();
  await page.locator('[data-testid="image-viewer-picture"][data-zoomed="false"]').waitFor();
  await page.keyboard.press("Escape");
  await viewer.waitFor({ state: "detached" });

  await shot("product");

  // One price: 25,000 less 20% on the rail as at the checkout, with the old price crossed out.
  const onRail = page.getByTestId("related-products").locator(`a[href$="${sale.id}"]`);
  await onRail.waitFor();
  const latin = (text) => text.replace(/[٠-٩]/g, (digit) => "٠١٢٣٤٥٦٧٨٩".indexOf(digit));
  const said = latin(await onRail.innerText())
    .replace(/\D+/g, " ")
    .trim();
  assert.match(said, /20 000 25 000$/, "the price now, then the one it was");

  // ── the reviews, and a guest's ♥ ───────────────────────────────────────────
  await moreOf(page.getByTestId("review-row"), 20, 25);
  await page.getByTestId("wishlist-button").click();
  await page.waitForURL((url) => url.pathname === `${home}/account/login`);
  await titled(`تسجيل الدخول — ${store.name}`);
  await page.getByRole("link", { name: "أنشئ حسابًا" }).click();
  await page.getByLabel("الاسم الكامل").fill("سارة كريم");
  await page.getByLabel("رقم الهاتف").fill(`07${String(Date.now()).slice(-9)}`);
  await page.locator("#customer-password").fill(PASSWORD);
  const meter = page.locator("#customer-password-strength");
  await meter.waitFor();
  const [below, field, name] = await Promise.all([
    meter.boundingBox(),
    page.locator("#customer-password").boundingBox(),
    page.getByLabel("الاسم الكامل").boundingBox(),
  ]);
  assert.ok(below.y > field.y && below.y > name.y, "the strength is under the password");
  assert.ok(below.y - field.y < 120, "and right under it");
  await page.locator("#customer-confirm-password").fill(PASSWORD);
  await page.getByRole("button", { name: "إنشاء الحساب" }).click();
  await page.waitForURL((url) => url.pathname === `${home}/products/${pictured.id}`);
  const heart = page.getByTestId("wishlist-button");
  await heart.click();
  await page.locator('[data-testid="wishlist-button"][aria-pressed="true"]').waitFor();
  await network(false);
  await heart.click();
  await alerts.first().waitFor();
  assert.equal(await heart.getAttribute("aria-pressed"), "true", "not removed, and he is told");
  await network(true);

  // ── the lists ──────────────────────────────────────────────────────────────
  const cards = page.getByTestId("product-card");
  await go("/products");
  await titled(`كل المنتجات — ${store.name}`);
  await moreOf(cards, 12, 24);
  await go(`/categories/${category.id}`);
  await titled(`${category.name} — ${store.name}`);
  await page.route("**/collections", (route) => route.abort());
  await go(`/collections/${collection.id}`);
  await page.getByText(FAILED).waitFor();
  assert.equal(await page.getByText("انتهى هذا العرض").count(), 0, "a failure is not an ending");
  await page.unroute("**/collections");
  await page.getByRole("button", { name: "إعادة المحاولة" }).click();
  await titled(`عروض الموسم — ${store.name}`);
  await moreOf(cards, 24, 30);

  // ── a bundle that stopped half way ─────────────────────────────────────────
  let adds = 0;
  await page.route("**/cart/items", (route) => {
    adds += 1;
    return adds === 2 ? route.abort() : route.continue();
  });
  await go(`/bundles/${bundle.id}`);
  await titled(`${bundle.name} — ${store.name}`);
  await page.getByTestId("bundle-page-add").click();
  await alerts.first().waitFor();
  await page.getByTestId("bundle-page-add").click();
  await page.waitForURL((url) => url.pathname === `${home}/cart`);
  await titled(`السلة — ${store.name}`);
  await page.unroute("**/cart/items");
  const lines = await prisma.cartItem.findMany({
    where: { storeId: store.id },
    select: { variantId: true, quantity: true },
  });
  const inCart = Object.fromEntries(lines.map((line) => [line.variantId, line.quantity]));
  assert.deepEqual(inCart, { [rows[2].variantId]: 2, [rows[3].variantId]: 1 });

  // ── his orders ─────────────────────────────────────────────────────────────
  const me = await prisma.customer.findFirstOrThrow({
    where: { storeId: store.id, fullName: "سارة كريم" },
  });
  const orders = [];
  for (let n = 1; n <= 12; n += 1)
    orders.push(await completedOrder(prisma, store.id, me.id, [pictured], `MINE-${n}`));
  await go("/account/orders");
  await titled(`طلباتي — ${store.name}`);
  await moreOf(page.locator("article"), 10, 12);
  await go(`/account/orders/${orders[0].id}`);
  await titled(`MINE-1 — ${store.name}`);
  const delivery = await page.getByTestId("order-delivery").innerText();
  const where = ["سارة كريم", "7701234567", "بغداد", "شارع الربيع", "جامع الرحمن", "قبل الوصول"];
  await page.getByTestId("order-delivery").scrollIntoViewIfNeeded();
  await shot("order");
  for (const said of where) assert.ok(delivery.includes(said), `«${said}» in ${delivery}`);
  await page.getByText("50 مل").first().waitFor();
  // ق-514: how it is paid; and an order that was cancelled does not carry the mark of a finished one.
  assert.ok(delivery.includes("الدفع عند الاستلام"), delivery);
  const stateMark = () => page.locator("main svg.lucide-circle-check").count();
  assert.ok(await stateMark(), "a finished order has the tick");
  await prisma.storeOrder.update({ where: { id: orders[1].id }, data: { status: "cancelled" } });
  await go(`/account/orders/${orders[1].id}`);
  await titled(`MINE-2 — ${store.name}`);
  await page.waitForLoadState("networkidle");
  await shot("cancelled");
  assert.equal(await stateMark(), 0, "a cancelled order has the tick of a finished one");

  // ── his returns: a yes says what he asked for (ق-557) ──────────────────────
  for (const [order, kind] of [
    [orders[2], "exchange"],
    [orders[3], "refund"],
  ])
    await prisma.returnRequest.create({
      data: {
        ...{ storeId: store.id, orderId: order.id, customerId: me.id, kind, status: "approved" },
        ...{ reason: "المقاس صغير", reversalDeadline: new Date() },
        ...{ decidedAt: new Date(), decidedByKind: "merchant", decidedById: store.merchantId },
      },
    });
  await go("/account/returns");
  const answerOf = (number) => page.locator("main li").filter({ hasText: number });
  await answerOf("MINE-4").getByText("أُرجع الطلب").waitFor();
  await answerOf("MINE-3").getByText("وافق التاجر على الاستبدال").waitFor();
  assert.equal(await answerOf("MINE-3").getByText("أُرجع الطلب").count(), 0);

  // ── his word on the store's offers ─────────────────────────────────────────
  await prisma.customer.update({ where: { id: me.id }, data: { email: `${runId}.s@codiq.test` } });
  await go("/account/preferences");
  const offers = page.getByTestId("marketing-switch");
  await offers.click();
  await page.locator('[data-testid="marketing-switch"][data-state="unchecked"]').waitFor();
  const stopped = () => prisma.notificationUnsubscribe.count({ where: { storeId: store.id } });
  assert.equal(await stopped(), 1);
  await network(false);
  await offers.click();
  await alerts.first().waitFor();
  assert.equal(await offers.getAttribute("data-state"), "unchecked", "still what is saved");
  await shot("offers");
  await network(true);
  await offers.click();
  await page.locator('[data-testid="marketing-switch"][data-state="checked"]').waitFor();
  assert.equal(await stopped(), 0);

  // ── every page: its content, never a failure in its place; and still there with no network ──
  const pages = [
    ["", "main h2, main h1"],
    ["/products?q=عطر", "article"],
    [`/products/${sale.id}`, "h1"],
    [`/categories/${category.id}`, "article"],
    [`/collections/${collection.id}`, "article"],
    [`/bundles/${bundle.id}`, "h1"],
    ["/cart", "h1"],
    ["/checkout", "h1"],
    ["/track", "h1"],
    ["/help", "h1"],
    ["/account/orders", "article"],
    [`/account/orders/${orders[0].id}`, "h1"],
    ["/account/wishlist", "h1"],
    ["/account/returns", "h1"],
    ["/account/addresses", "h1"],
    ["/account/preferences", "h1"],
    ["/account/messages", "h1, h2"],
  ];
  for (const [path, content] of pages) {
    await go(path);
    const body = page.locator("main").locator(content.replaceAll("main ", "")).first();
    await body.waitFor();
    await page.waitForLoadState("networkidle");
    assert.equal(await page.getByText(FAILED).count(), 0, `${path}: its content`);
    await page.waitForFunction((name) => document.title.includes(name), store.name);
    const words = await body.innerText();
    await network(false);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForTimeout(150);
    assert.equal(await body.innerText(), words, `${path}: the same without a network`);
    assert.equal(await page.getByText(FAILED).count(), 0, `${path}: no failure in its place`);
    await network(true);
  }

  // Who he is was not answered: his page says so, and does not ask him to sign in again.
  await page.route("**/account", (route) =>
    route.request().resourceType() === "document" ? route.continue() : route.abort()
  );
  await go("/account/orders");
  await page.getByText("تعذّر الوصول إلى حسابك").first().waitFor();
  await page.unroute("**/account");
  await page.getByRole("button", { name: "إعادة المحاولة" }).click();
  await shown(page.locator("article"), 10);

  // ── what did not arrive, and what is not there ─────────────────────────────
  await page.route("**/public-config", (route) => route.abort());
  await go(`/products/${sale.id}`);
  await page.getByRole("heading", { name: sale.name }).first().waitFor();
  const missing = page.getByTestId("store-face-notice");
  await missing.waitFor();
  await shot("face");
  await page.unroute("**/public-config");
  await missing.getByRole("button", { name: "أعد المحاولة" }).click();
  await missing.waitFor({ state: "detached" });
  await titled(`${sale.name} — ${store.name}`);
  // ق-514: categories that did not arrive are not «the store has none».
  await page.route("**/categories*", (route) =>
    route.request().resourceType() === "document" ? route.continue() : route.abort()
  );
  await go("");
  const unread = page.getByTestId("store-categories-notice");
  await unread.waitFor();
  await shot("categories");
  await page.unroute("**/categories*");
  await unread.getByRole("button", { name: "أعد المحاولة" }).click();
  await unread.waitFor({ state: "detached" });
  // ق-514: the slides stop at a press, and stay where he left them until the next one.
  await prisma.storeBanner.create({
    data: {
      storeId: store.id,
      objectKey: `${runId}/banner-2`,
      contentType: "image/png",
      byteSize: 100,
      altText: "شريحة الشتاء",
      sortOrder: 1,
    },
  });
  await go("");
  const slider = page.getByTestId("storefront-hero");
  await slider.getByRole("button", { name: "إيقاف الحركة" }).click();
  await slider.getByRole("button", { name: "تشغيل الحركة" }).waitFor();
  await page.evaluate(() => document.activeElement.blur());
  const placeOf = () => slider.getByAltText("شريحة العيد").first().boundingBox();
  const place = await placeOf();
  await page.waitForTimeout(7_000);
  await shot("slider");
  assert.deepEqual(await placeOf(), place, "a stopped slide moved");
  await slider.getByRole("button", { name: "تشغيل الحركة" }).click();
  await page.waitForTimeout(8_000);
  assert.notDeepEqual((await placeOf()).x, place.x, "it moves again once asked");

  // ق-514: no rating is chosen for him, and nothing is sent without one.
  await go(`/products/${sale.id}`);
  const stars = page.locator('input[name="rating"]');
  await stars.first().waitFor({ state: "attached" });
  assert.equal(await page.locator('input[name="rating"]:checked').count(), 0, "chosen for him");
  const review = page.locator("form").filter({ has: stars });
  assert.ok(await review.getByRole("button").isDisabled(), "it can be sent without a rating");
  await review.locator("label").nth(3).click();
  assert.ok(await review.getByRole("button").isEnabled());
  await go(`/products/${randomUUID()}`);
  await page.getByText("هذا المنتج غير متاح").waitFor();
  await page.getByRole("button", { name: "تصفّح منتجات المتجر" }).click();
  await cards.first().waitFor();
  await page.goto(`${base}/store/${runId}-none/products`);
  await page.getByTestId("store-not-found").getByRole("heading").waitFor();

  assert.deepEqual(opened.errors, [], "no script error on the way");
  console.log(JSON.stringify({ suite: "store-pages.browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
