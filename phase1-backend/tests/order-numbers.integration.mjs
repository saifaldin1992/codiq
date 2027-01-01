/**
 * ق-469, ق-470 — the number a customer reads over the phone, and the place the courier asks for.
 *
 *   1. A store counts its own orders from 1001: a guest's, a landing form's, one the merchant
 *      types and an exchange follow one another; the shop next door starts at 1001 too.
 *   2. Many at once: no number twice and none skipped, and a refused order takes none.
 *   3. Orders already placed keep their numbers, and the count starts above any short one.
 *   4. The customer follows his order by the short number, in his own digits; whoever tries
 *      numbers against one phone is stopped for the day, and finding costs him nothing.
 *   5. Every delivery has «أقرب نقطة دالة» (ق-565), whoever writes the order; it reaches the
 *      order, the label, the courier's file and the store's own, and an exchange goes to the same
 *      place. An address saved with a street before keeps it, in the same line, until he edits it.
 *
 * Run: pnpm orders:numbers
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { jsonRequest } from "./helpers/json-request.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { storefrontBuyer } from "./helpers/storefront-buyer.mjs";

process.env.SESSION_JWT_SECRET ??= "order-numbers-test-secret-only-not-for-production";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
const { createApp } = await import("../src/http/app.ts");
const { prisma } = await import("../src/db/prisma.ts");

const testId = `num${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const LANDMARK = "مقابل جامع الرحمن";
const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const request = jsonRequest(base, { parse: "text" });
const clearLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
const phoneOf = (n) =>
  `0772${String(Number(digits) + n)
    .slice(-7)
    .padStart(7, "0")}`;

/** A store with one product and Baghdad delivery, and the ways an order is made in it. */
async function shop(tag, n) {
  const { token, ...store } = await merchantWithOneStore(request, prisma, {
    testId,
    tag,
    phone: `+96477${n}${digits}`,
    password: "OrderNumbers!2026",
  });
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 5000, isEnabled: true },
  });
  const product = await prisma.product.create({
    data: { storeId: store.id, sku: `N-${tag}`, name: "مصباح", priceIqd: 20000, stockQuantity: 90 },
  });
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id },
  });
  const at = `/merchant/stores/${store.slug}`;
  const merchant = (path, init) => request(`${at}${path}`, { token, ...init });
  const guest = async (phone, address = {}, terms = {}) => {
    const shopper = cookieBrowser(base);
    const added = await shopper.request(`/store/${store.slug}/cart/items`, {
      method: "POST",
      body: { productId: product.id, quantity: 1 },
    });
    assert.equal(added.status, 200, JSON.stringify(added.payload));
    const place = { governorate: "Baghdad", city: "بغداد", landmark: "الكرادة، شارع ٦٢" };
    return shopper.request(`/store/${store.slug}/checkout/guest`, {
      method: "POST",
      headers: { "idempotency-key": randomUUID() },
      body: {
        cartVersion: added.payload.cart.version,
        fullName: "زينب كاظم",
        phone,
        address: { recipientName: "زينب كاظم", phoneContact: phone, ...place, ...address },
        paymentMethodCode: "cod",
        ...terms,
      },
    });
  };
  const landing = (phone, extra = {}, shopper = cookieBrowser(base)) =>
    shopper.request(`/store/${store.slug}/checkout/landing`, {
      method: "POST",
      headers: { "idempotency-key": randomUUID() },
      body: {
        variantId: variant.id,
        quantity: 1,
        fullName: "حيدر علي",
        phone,
        governorate: "Baghdad",
        city: "بغداد",
        landmark: "حي الجامعة، زقاق ٤",
        ...extra,
      },
    });
  const typed = (address = {}) =>
    merchant("/manual-orders", {
      method: "POST",
      body: {
        idempotencyKey: randomUUID(),
        customer: { fullName: "زبون بالهاتف", phone: phoneOf(70) },
        address: { governorate: "بغداد", city: "الكرادة", landmark: "شارع ٦٢، دار ٤", ...address },
        items: [{ variantId: variant.id, quantity: 1 }],
      },
    });
  const track = (orderNumber, phone) =>
    request(`/store/${store.slug}/orders/track`, { method: "POST", body: { orderNumber, phone } });
  return { store, product, variant, merchant, guest, landing, typed, track };
}

const numberOf = ({ status, payload }) => {
  assert.equal(status, 201, JSON.stringify(payload));
  return payload.order.orderNumber;
};

try {
  await clearLimits();
  const A = await shop("a", 1);
  const B = await shop("b", 2);

  // ── 5 first: no delivery without a landmark (ق-565), and its words are kept as typed ──────
  const without = { landmark: undefined };
  for (const refused of [
    await A.guest(phoneOf(1), without),
    await A.guest(phoneOf(1), { landmark: " " }),
    await A.landing(phoneOf(1), without),
    await A.landing(phoneOf(1), { landmark: "هن" }),
  ]) {
    assert.equal(refused.status, 400, JSON.stringify(refused.payload));
    assert.equal(refused.payload.error.message, "أقرب نقطة دالة: اكتبها ليصل إليك المندوب.");
  }
  const byHand = await A.typed(without);
  assert.equal(byHand.status, 422, JSON.stringify(byHand.payload));
  assert.match(JSON.stringify(byHand.payload.error), /landmark/);
  assert.equal(await prisma.storeOrder.count({ where: { storeId: A.store.id } }), 0);
  const plain = await A.guest(phoneOf(1));
  const haydar = cookieBrowser(base);
  const placed = await A.landing(phoneOf(2), { landmark: ` ${LANDMARK} ` }, haydar);

  // ── 1. each store counts for itself ──────────────────────────────────────────────────────
  assert.deepEqual([numberOf(plain), numberOf(placed)], ["1001", "1002"], "from 1001, one by one");
  assert.equal(numberOf(await A.typed()), "1003", "an order the merchant types is the next one");
  assert.equal(numberOf(await B.guest(phoneOf(1))), "1001", "the shop next door has its own");

  const row = (orderNumber, { store } = A) =>
    prisma.storeOrder.findFirstOrThrow({ where: { storeId: store.id, orderNumber } });
  const first = await row("1001");
  assert.deepEqual(
    [first.shippingAddressLine1, first.shippingAddressLine2, first.shippingLandmark],
    [null, "بغداد", "الكرادة، شارع ٦٢"]
  );
  assert.equal((await row("1003")).shippingLandmark, "شارع ٦٢، دار ٤", "…and one he typed");
  const marked = await row("1002");
  assert.equal(marked.shippingLandmark, LANDMARK);
  const long = await A.guest(phoneOf(3), { landmark: "ن".repeat(301) });
  assert.equal(long.status, 400, JSON.stringify(long.payload));
  assert.match(long.payload.error.message, /أقرب نقطة دالة: حتى 300 حرف/);

  // …and it reaches whoever carries the parcel
  const seen = await A.merchant(`/orders/${marked.id}`);
  assert.equal(seen.payload.order.shippingLandmark, LANDMARK, "the order's page");
  const sheet = await A.merchant(`/orders/print/sheet?ids=${marked.id}`);
  assert.equal(sheet.payload.orders[0].shippingLandmark, LANDMARK, "the label");
  const columnOf = (csv, name) => {
    const [head, ...lines] = csv
      .replace(/^\ufeff/, "")
      .trim()
      .split(/\r?\n/);
    const at = head.split(",").indexOf(name);
    return lines.map((line) => line.split(",")[at]?.replace(/^"|"$/g, ""));
  };
  const file = await A.merchant("/orders/export.csv");
  assert.ok(columnOf(file.payload, "shipping_landmark").includes(LANDMARK), "the store's file");

  // ── 1, the exchange: the next number, to the same place ──────────────────────────────────
  let { version } = marked;
  for (const toStatus of ["processing", "preparation", "out_for_delivery", "completed"]) {
    const moved = await A.merchant(`/orders/${marked.id}/status`, {
      method: "POST",
      body: {
        toStatus,
        expectedVersion: version,
        ...(toStatus === "out_for_delivery" ? { courierName: "شركة الفهد" } : {}),
      },
    });
    assert.equal(moved.status, 200, JSON.stringify(moved.payload));
    version = moved.payload.order.version;
  }
  const courier = await A.merchant("/orders/manifest.csv");
  assert.ok(
    columnOf(courier.payload, "shipping_landmark").includes(LANDMARK),
    "the courier's file"
  );
  const mine = `/store/${A.store.slug}/account/orders/${marked.id}/returns`;
  const asked = await haydar.request(mine, {
    method: "POST",
    body: { reason: "وصلني غير ما طلبت", kind: "exchange" },
  });
  assert.equal(asked.status, 201, JSON.stringify(asked.payload));
  const agreed = await A.merchant(`/returns/${asked.payload.request.id}/decision`, {
    method: "POST",
    body: { approve: true },
  });
  assert.equal(agreed.status, 200, JSON.stringify(agreed.payload));
  const swapped = await prisma.storeOrder.findUniqueOrThrow({
    where: { id: agreed.payload.request.exchangeOrderId },
  });
  assert.deepEqual(
    [swapped.orderNumber, swapped.source, swapped.shippingLandmark],
    ["1004", "exchange", LANDMARK]
  );

  // ── 2. many at once ──────────────────────────────────────────────────────────────────────
  await clearLimits();
  const refused = await A.guest(phoneOf(4), {}, { expectedTotalIqd: 1 });
  assert.equal(refused.status, 409, JSON.stringify(refused.payload));
  const crowd = await Promise.all(Array.from({ length: 8 }, (_, n) => A.guest(phoneOf(10 + n))));
  assert.deepEqual(
    crowd.map(numberOf).sort(),
    Array.from({ length: 8 }, (_, n) => String(1005 + n)),
    "no number twice, none skipped, and none spent on the refused order"
  );

  // ── 3. the orders a store already has ────────────────────────────────────────────────────
  const C = await shop("c", 3);
  for (const orderNumber of ["SF-1700000000000-AB12CD34EF", "4096"])
    await prisma.storeOrder.create({
      data: {
        storeId: C.store.id,
        orderNumber,
        status: "new",
        customerName: "زبون سابق",
        recipientPhone: "+9647700000000",
        shippingGovernorate: "Baghdad",
        shippingAddressLine1: "شارع ١",
        subtotalIqd: 1000,
        deliveryFeeIqd: 0,
        totalIqd: 1000,
      },
    });
  assert.equal(numberOf(await C.guest(phoneOf(1))), "4097", "above a short number it already has");
  assert.equal((await row("SF-1700000000000-AB12CD34EF", C)).customerName, "زبون سابق");

  // ── 4. following it ──────────────────────────────────────────────────────────────────────
  await clearLimits();
  for (const words of ["1001", "١٠٠١", "۱۰۰۱", " # 1001 "]) {
    const found = await A.track(words, phoneOf(1));
    assert.equal(found.status, 200, `${words}: ${JSON.stringify(found.payload)}`);
    assert.equal(found.payload.order.orderNumber, "1001");
  }
  assert.equal((await A.track("1001", phoneOf(2))).status, 404, "another's number tells nothing");
  // The ten-minute window opens again and again; the day's does not.
  const askedAllDay = async (phone, numberAt) => {
    const answers = [];
    for (let n = 0; n < 32; n += 1) {
      if (n % 8 === 0)
        await prisma.$executeRaw`DELETE FROM storefront_rate_limits WHERE scope = 'order_track'`;
      answers.push((await A.track(numberAt(n), phone)).status);
    }
    return answers;
  };
  const guessing = await askedAllDay(phoneOf(60), (n) => String(5000 + n));
  assert.deepEqual(guessing.slice(28), [404, 404, 429, 429], "thirty misses a day");
  const his = await askedAllDay(phoneOf(1), () => "1001");
  assert.deepEqual(new Set(his), new Set([200]), "his own order, as often as he likes");

  // ── 5 again: an address in the book ──────────────────────────────────────────────────────
  const { slug } = B.store;
  const buyer = storefrontBuyer({
    request,
    prisma,
    base,
    slug,
    testId,
    password: "OrderBook!2026",
  });
  const amal = await buyer.shopper(7);
  const book = `/store/${slug}/account/addresses`;
  const saved = async () => (await request(book, { token: amal.token })).payload.addresses[0];
  const orderNow = async () => {
    await buyer.add(amal, B.product.id, B.variant.id, 1);
    const paid = await buyer.pay(amal);
    assert.equal(paid.status, 201, JSON.stringify(paid.payload));
    const { shippingAddressLine1, shippingLandmark } = paid.payload.order;
    return [shippingAddressLine1, shippingLandmark];
  };
  const before = (street, landmark) =>
    prisma.customerAddress.update({
      where: { id: amal.addressId },
      data: { fullAddress: street, landmark },
    });
  await before("شارع ٦٢، دار ٤", null);
  assert.equal((await saved()).landmark, "شارع ٦٢، دار ٤", "a street alone stands for it");
  assert.deepEqual(await orderNow(), [null, "شارع ٦٢، دار ٤"]);
  await before("شارع ٦٢، دار ٤", LANDMARK);
  assert.equal((await saved()).landmark, `شارع ٦٢، دار ٤ — ${LANDMARK}`, "and both are read");
  assert.deepEqual(await orderNow(), [null, `شارع ٦٢، دار ٤ — ${LANDMARK}`]);
  const edit = (body) =>
    request(`${book}/${amal.addressId}`, { method: "PATCH", token: amal.token, body });
  assert.equal((await edit({ isDefault: true })).status, 200);
  assert.equal((await saved()).landmark, `شارع ٦٢، دار ٤ — ${LANDMARK}`, "not touched, it stays");
  assert.equal((await edit({ landmark: "" })).status, 400, "an address is not left without one");
  assert.equal((await edit({ landmark: LANDMARK })).status, 200);
  assert.deepEqual(await orderNow(), [null, LANDMARK], "what he wrote last is the whole of it");
  console.log(JSON.stringify({ suite: "order-numbers", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
