/**
 * ق-550 — paying by card in a merchant's own store, with the TEST gateway.
 *
 *   1. CLOSED: with the platform's switch off the merchant cannot switch the card on, the
 *      storefront offers cash alone, and an order that names the card is refused.
 *   2. OPEN for one store: the merchant switches it on; another store still refuses it, the
 *      storefront's own list still shows cash, and the market never takes a store's card.
 *   3. PAID: a guest's order waits for its payment and the store cannot accept it; a notice with a
 *      wrong signature or a wrong amount changes nothing; the right one pays it once.
 *   4. GIVEN BACK: the store cancels a paid order and the gateway is asked for the whole amount,
 *      once.
 *   5. UNPAID: thirty minutes later the order is cancelled and its stock is back; so is an order
 *      whose payment was never opened.
 *   6. THE GATEWAY REFUSES: the order is cancelled, his cart is as it was, and the same press then
 *      places a new one. Two answers to one press name one payment.
 *   7. The owner's ledger lists it with the end of the phone on the order.
 *
 * Run: pnpm store:card:test
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { firstDayStores } from "./helpers/first-day-store.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { jsonRequest } from "./helpers/json-request.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";
import { storefrontBuyer } from "./helpers/storefront-buyer.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
process.env.CODIQ_PAYMENTS_PROVIDER = "fake";
process.env.CODIQ_PAYMENTS_WEBHOOK_SECRET = "test-only-webhook-secret-of-at-least-32-chars";
const testId = `scard${Date.now().toString(36)}`;
const { prisma, server, base } = await startTestApi("store-card-test-secret-only");
const request = jsonRequest(base);
const { signUp, addProduct } = firstDayStores({ prisma, base, request, testId });
const { domainEvents } = await import("../src/events/domain-events.ts");
const { cardGateway, signNotification } =
  await import("../src/modules/market-payments/providers.ts");
const { asGuest, guestCheckout } = await import("../src/services/guest-checkout.service.ts");
const { expireStalePayments } = await import("../src/modules/market-payments/payments.service.ts");

const MINUTE = 60_000;
let phones = 0;
/** A guest with one lamp in his cart, and the press on «تأكيد الطلب» he may make more than once. */
async function guestAt(store, productId) {
  const browser = cookieBrowser(base);
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
  const added = await browser.request(`/store/${store.slug}/cart/items`, {
    method: "POST",
    body: { productId, quantity: 2 },
  });
  assert.equal(added.status, 200, JSON.stringify(added.payload));
  phones += 1;
  const phone = `0782${String(Date.now()).slice(-5)}${String(phones).padStart(2, "0")}`;
  const key = randomUUID();
  const terms = {
    cartVersion: added.payload.cart.version,
    fullName: "زينب كاظم",
    phone,
    address: {
      recipientName: "زينب كاظم",
      phoneContact: phone,
      governorate: "Baghdad",
      city: "المركز",
      fullAddress: "شارع ٦٢، دار ٤",
    },
  };
  const press = (paymentMethodCode) =>
    browser.request(`/store/${store.slug}/checkout/guest`, {
      method: "POST",
      headers: { "idempotency-key": key },
      body: { ...terms, paymentMethodCode },
    });
  /** The order placed, and the process gone before its payment was opened. */
  const cutOff = async () => {
    const token = browser.cookie(`codiq_cart_${store.slug}`);
    const { result } = await asGuest(store.id, terms, (customer) =>
      guestCheckout(store.id, customer, token, {
        ...terms,
        idempotencyKey: key,
        paymentMethodCode: "card",
      })
    );
    return result;
  };
  return { browser, phone, press, cutOff };
}
async function paidByCard(store, productId) {
  const guest = await guestAt(store, productId);
  const placed = await guest.press("card");
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  return { ...guest, ...placed.payload };
}
const paymentRow = (id) => prisma.marketPayment.findUniqueOrThrow({ where: { id } });
const notice = async (paymentId, { type = "payment.succeeded", amountIqd, signature } = {}) => {
  const row = await paymentRow(paymentId);
  const raw = JSON.stringify({
    eventId: randomUUID(),
    type,
    providerRef: row.providerRef,
    amountIqd: amountIqd ?? row.amountIqd,
  });
  const send = async () => {
    const response = await fetch(`${base}/payments/webhooks/card`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-codiq-signature": signature ?? signNotification(raw),
      },
      body: raw,
    });
    return { status: response.status, payload: await response.json() };
  };
  return { send, answer: await send() };
};
const orderRow = (id) =>
  prisma.storeOrder.findUniqueOrThrow({
    where: { id },
    select: { status: true, paymentStatus: true, version: true, totalIqd: true },
  });
const heldOf = async (productId) =>
  (
    await prisma.inventoryReservation.aggregate({
      where: { productId, status: "active" },
      _sum: { quantity: true },
    })
  )._sum.quantity ?? 0;
const move = async (store, orderId, toStatus) => {
  const { version } = await orderRow(orderId);
  const answer = await request(`/merchant/stores/${store.slug}/orders/${orderId}/status`, {
    method: "POST",
    token: store.token,
    body: { toStatus, expectedVersion: version },
  });
  await domainEvents.drain();
  return answer;
};
const methodsOf = async (store) =>
  (await request(`/merchant/stores/${store.slug}/payment-methods`, { token: store.token })).payload
    .methods;
const switchCard = (store) =>
  request(`/merchant/stores/${store.slug}/payment-methods/card`, {
    method: "PUT",
    token: store.token,
    body: { isEnabled: true },
  });
const offeredAt = async (store) =>
  (await request(`/store/${store.slug}/public-config`)).payload.paymentMethods.map(
    (method) => method.code
  );

const refunds = [];
const gateway = cardGateway();
const { createSession, refund } = gateway;
gateway.refund = async (input) => {
  refunds.push(input);
  return refund(input);
};

try {
  const open = await signUp("a", 1);
  const shut = await signUp("b", 2);
  const lamp = await addProduct(open, { stockQuantity: 50 });
  const shutLamp = await addProduct(shut, { stockQuantity: 50 });
  const ownerToken = await platformOwnerToken(request, testId);

  // 1 — closed.
  assert.equal((await switchCard(open)).status, 422, "1: the merchant cannot open it himself");
  const closed = (await methodsOf(open)).find((method) => method.code === "card");
  assert.equal(closed.available, false, "1: his screen says so");
  assert.deepEqual(await offeredAt(open), ["cod"], "1: cash alone");
  const early = await (await guestAt(open, lamp.id)).press("card");
  assert.equal(early.status, 422, "1: no order by card");
  assert.equal(early.payload.error.code, "PAYMENT_METHOD_NOT_SUPPORTED");

  // 2 — open for one store.
  const flags = await request("/platform/feature-flags", { token: ownerToken });
  const flag = flags.payload.flags.find((row) => row.code === "store_card_payments");
  assert.equal(flag?.enabledDefault, false, "2: the switch is there, and off");
  const rule = await request("/platform/feature-flags/store_card_payments/rules", {
    method: "POST",
    token: ownerToken,
    body: { scope: "store", enabled: true, storeSlug: open.slug },
  });
  assert.equal(rule.status, 201, JSON.stringify(rule.payload));
  const waiting = await (await guestAt(open, lamp.id)).press("card");
  assert.equal(waiting.status, 422, "2: open here, and the merchant did not switch it on yet");
  const switched = await switchCard(open);
  assert.equal(switched.status, 200, JSON.stringify(switched.payload));
  assert.equal(switched.payload.methods.find((method) => method.code === "card").enabled, true);
  assert.equal((await switchCard(shut)).status, 422, "2: the other store still cannot");
  const elsewhere = await (await guestAt(shut, shutLamp.id)).press("card");
  assert.equal(elsewhere.status, 422, "2: nor its customers");
  assert.deepEqual(await offeredAt(open), ["cod"], "2: no page yet, so the storefront lists cash");
  const cashOff = await request(`/merchant/stores/${open.slug}/payment-methods/cod`, {
    method: "PUT",
    token: open.token,
    body: { isEnabled: false },
  });
  assert.equal(cashOff.status, 422, "2: cash is still the only way the storefront shows");

  // 3 — paid.
  const first = await paidByCard(open, lamp.id);
  const { paymentId, redirectUrl } = first.payment;
  assert.equal(redirectUrl, `/store/${open.slug}/pay/${paymentId}`, "3: he pays in this store");
  assert.equal(first.order.paymentStatus, "awaiting_payment");
  const tooEarly = await move(open, first.order.id, "processing");
  assert.equal(tooEarly.payload.error?.code, "ORDER_PAYMENT_PENDING", "3: not accepted yet");
  const opened = await paymentRow(paymentId);
  assert.deepEqual([opened.status, opened.storeId], ["pending", open.id], "3: this store's own");
  const repeated = await first.press("card");
  assert.equal(repeated.status, 200);
  assert.equal(repeated.payload.payment.paymentId, paymentId, "3: one press, one payment");

  const forged = await notice(paymentId, { signature: "0".repeat(64) });
  assert.equal(forged.answer.status, 401, "3: a wrong signature");
  const short = await notice(paymentId, { amountIqd: 1000 });
  assert.equal(short.answer.status, 422, "3: a wrong amount");
  assert.equal((await orderRow(first.order.id)).paymentStatus, "awaiting_payment");
  const right = await notice(paymentId);
  assert.equal(right.answer.payload.status, "paid", JSON.stringify(right.answer));
  assert.equal((await right.send()).payload.duplicate, true, "3: the same notice twice");
  assert.equal((await orderRow(first.order.id)).paymentStatus, "paid");
  const again = await first.press("card");
  assert.equal(again.status, 200);
  assert.equal(again.payload.payment, undefined, "3: a paid order opens no payment");
  assert.equal((await move(open, first.order.id, "processing")).status, 200, "3: accepted now");

  // the same for a customer with an account.
  const slug = open.slug;
  const password = "StoreCard!2026Pass";
  const buyer = storefrontBuyer({ request, prisma, base, slug, testId, password });
  const member = await buyer.shopper(1);
  await buyer.add(member, lamp.id, undefined, 1);
  const byMember = await buyer.pay(member, { paymentMethodCode: "card" });
  assert.equal(byMember.status, 201, JSON.stringify(byMember.payload));
  const settled = await notice(byMember.payload.payment.paymentId);
  assert.equal(settled.answer.payload.status, "paid", "3: a customer with an account pays too");

  // 4 — given back.
  assert.equal((await move(open, first.order.id, "cancelled")).status, 200);
  const returned = await orderRow(first.order.id);
  assert.equal(returned.paymentStatus, "refunded", "4: the order says so");
  assert.deepEqual(
    refunds.map((row) => row.amountIqd),
    [returned.totalIqd],
    "4: the whole amount, asked once"
  );
  const after = await paymentRow(paymentId);
  assert.deepEqual([after.status, after.refundedIqd], ["refunded", returned.totalIqd]);

  // 5 — unpaid: the card is declined, and then his time is over.
  const held = await heldOf(lamp.id);
  const second = await paidByCard(open, lamp.id);
  const declined = await notice(second.payment.paymentId, { type: "payment.failed" });
  assert.equal(declined.answer.payload.status, "failed", JSON.stringify(declined.answer));
  const cut = await (await guestAt(open, lamp.id)).cutOff();
  assert.equal(await heldOf(lamp.id), held + 4, "5: both hold their stock");
  await expireStalePayments(new Date(Date.now() + 29 * MINUTE));
  assert.equal((await orderRow(second.order.id)).status, "new", "5: he still has a minute");
  assert.equal((await orderRow(cut.order.id)).status, "new");
  await expireStalePayments(new Date(Date.now() + 31 * MINUTE));
  await domainEvents.drain();
  assert.equal((await orderRow(second.order.id)).status, "cancelled", "5: his time is over");
  assert.equal((await orderRow(cut.order.id)).status, "cancelled", "5: nobody could pay it");
  assert.equal(await heldOf(lamp.id), held, "5: their stock is back");
  const late = await notice(second.payment.paymentId);
  assert.equal(late.answer.payload.status, "refunded", "5: money that came late goes back");

  // 6 — the gateway refuses.
  gateway.createSession = async () => {
    throw new Error("the gateway is down");
  };
  const third = await guestAt(open, lamp.id);
  const refused = await third.press("card");
  assert.equal(refused.status, 502, JSON.stringify(refused.payload));
  assert.equal(refused.payload.error.code, "PAYMENT_PROVIDER_UNAVAILABLE");
  const cart = await third.browser.request(`/store/${open.slug}/cart`);
  assert.equal(cart.payload.cart.items.length, 1, "6: his cart is as it was");
  assert.equal(await heldOf(lamp.id), held, "6: nothing is held for the refused order");
  gateway.createSession = createSession;
  const retried = await third.press("card");
  assert.equal(retried.status, 201, JSON.stringify(retried.payload));
  assert.ok(retried.payload.payment.redirectUrl, "6: the same press places a new order");
  const approved = await notice(retried.payload.payment.paymentId);
  assert.equal(approved.answer.payload.status, "paid", JSON.stringify(approved.answer));

  // 7 — the owner's ledger.
  const ledger = await request("/platform/market/payments?limit=100", { token: ownerToken });
  const mine = ledger.payload.payments.find((row) => row.id === paymentId);
  assert.equal(mine?.shopperPhone, `•••${first.phone.slice(-4)}`, JSON.stringify(mine));
  assert.deepEqual(Object.keys(mine.order).sort(), ["orderNumber", "status"]);

  // and with no provider at all, the switch alone opens nothing.
  delete process.env.CODIQ_PAYMENTS_PROVIDER;
  const off = await (await guestAt(open, lamp.id)).press("card");
  assert.equal(off.status, 422, "without a provider there is no card");
  console.log(JSON.stringify({ suite: "store-card-payment", ok: true }));
} finally {
  await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
}
