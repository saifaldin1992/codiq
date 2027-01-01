/**
 * ق-566 — a new order on the merchant's phone, and its mail beside it always.
 *
 *   1. The merchant alone says yes for his own phone; an employee's session is refused.
 *   2. One order: a push that opens that order, and a mail. His second store reaches the same
 *      phone with its own name and address; another merchant's phone hears nothing.
 *   3. An order he typed himself is no news to him.
 *   4. His mail of a new order has no switch: the old one is refused, and with the store's
 *      notifications off the mail still goes. The customer's copy follows that switch.
 *   5. The platform's owner alone stops the mail, store by store, and it is on the record; the
 *      merchant reads that it is stopped, and his phone still hears.
 *   6. Ending the other devices, or a new password, ends their notifications too.
 *
 * Run: pnpm push:merchant:test
 */
import assert from "node:assert/strict";
import { browserKeys } from "./helpers/fake-push-service.mjs";
import { messagingWorld } from "./helpers/messaging-world.mjs";
import { pushStage } from "./helpers/push-stage.mjs";

const testId = `mpush${Date.now().toString(36)}`;
const digits = String(Date.now() + 23).slice(-7);
const stage = await pushStage();
const { prisma, domainEvents, push, base } = stage;
stage.keysOn();
const PATH = "/merchant/push/subscription";
const phone = browserKeys();
const yes = (api, name) =>
  api.request(PATH, { method: "PUT", body: stage.subscription(name, phone, true) });
const seenBy = (name) => stage.seenBy(name, phone);
const mails = (orderId) =>
  prisma.notificationOutbox.findMany({
    where: { orderId, eventType: "order.created" },
    select: { recipientKind: true, recipient: true },
  });

let world;
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const { client, A, A2, B, shopper, staffA } = world;
  const settings = `/merchant/stores/${A.store.slug}/notifications/settings`;
  async function order(store) {
    const placed = await world.buy(shopper, store);
    await domainEvents.drain();
    return {
      ...placed,
      page: `/merchant/stores/${store.store.slug}/dashboard/orders/${placed.id}`,
    };
  }
  const news = (store, placed) => ({
    title: store.store.name,
    body: `طلب جديد رقم ${placed.orderNumber}`,
    url: placed.page,
    tag: `new-order-${placed.id}`,
  });

  await prisma.notificationSettings.createMany({
    data: [A, A2].map(({ store }) => ({ storeId: store.id, isEnabled: true })),
    skipDuplicates: true,
  });

  // ── 1. whose phone ──
  assert.equal((await yes(client(), "nobody")).status, 401);
  assert.notEqual((await yes(staffA, "staff")).status, 200, "an employee is not the merchant");
  const said = await yes(A.api, "a");
  assert.deepEqual(said.payload, { subscribed: true, marketing: false }, "no offers go to him");
  const read = await A.api.request(`${PATH}?endpoint=${encodeURIComponent(push.endpoint("a"))}`);
  assert.equal(read.payload.subscribed, true);
  assert.equal((await yes(B.api, "b")).status, 200);

  // ── 2. one order, the phone and the mail ──
  const first = await order(A);
  assert.deepEqual(seenBy("a"), [news(A, first)]);
  assert.equal(push.received.at(-1).headers.urgency, "high", "a sleeping phone wakes");
  const toMerchant = { recipientKind: "merchant", recipient: A.email };
  assert.deepEqual(
    (await mails(first.id)).filter((row) => row.recipientKind === "merchant"),
    [toMerchant]
  );
  const second = await order(A2);
  assert.deepEqual(seenBy("a").at(-1), news(A2, second), "one yes covers every store of his");
  assert.equal(seenBy("b").length, 0);

  // ── 3. his own order ──
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: A.product.id },
  });
  const typed = await A.api.request(`/merchant/stores/${A.store.slug}/manual-orders`, {
    method: "POST",
    body: {
      idempotencyKey: `${testId}-typed-order`,
      customer: { fullName: "زبون الهاتف", phone: `07701${digits.slice(0, 6)}` },
      address: { governorate: "بغداد", city: "الكرادة", landmark: "قرب الجامع" },
      items: [{ variantId: variant.id, quantity: 1 }],
    },
  });
  assert.equal(typed.status, 201, JSON.stringify(typed.payload));
  await domainEvents.drain();
  assert.equal(seenBy("a").length, 2, "an order he typed is no news");

  // ── 4. the mail has no switch of his ──
  const old = await A.api.request(settings, {
    method: "PUT",
    body: { preferences: { orderCreated: false } },
  });
  assert.equal(old.status, 422);
  const quiet = await A.api.request(settings, { method: "PUT", body: { isEnabled: false } });
  assert.equal(quiet.payload.settings.orderMail, true);
  const third = await order(A);
  assert.deepEqual(await mails(third.id), [toMerchant], "his mail, and no copy to the customer");

  // ── 5. the owner's switch ──
  const owner = await world.platformOwner();
  const rules = `/platform/stores/${A.store.slug}/messaging-caps`;
  const theirs = await A.api.request(rules, { method: "PUT", body: { orderMail: false } });
  assert.equal(theirs.status, 403);
  const stopped = await owner.request(rules, { method: "PUT", body: { orderMail: false } });
  assert.equal(stopped.status, 200, JSON.stringify(stopped.payload));
  assert.equal(stopped.payload.orderMail, false);
  const record = await prisma.platformAuditEvent.findFirstOrThrow({
    where: { entityType: "store", entityId: A.store.id, action: "setting_changed" },
    orderBy: { createdAt: "desc" },
  });
  assert.deepEqual(
    [record.metadata.before.orderMail, record.metadata.after.orderMail],
    [true, false]
  );
  assert.equal((await A.api.request(settings)).payload.settings.orderMail, false);
  const fourth = await order(A);
  assert.deepEqual(await mails(fourth.id), []);
  assert.deepEqual(seenBy("a").at(-1), news(A, fourth), "the phone still hears");
  await owner.request(rules, { method: "PUT", body: { orderMail: true } });
  assert.deepEqual(await mails((await order(A)).id), [toMerchant]);

  // ── 6. the other devices ──
  const mine = () => prisma.pushSubscription.count({ where: { merchantId: A.merchantId } });
  assert.equal(await mine(), 1);
  await A.api.request("/auth/sessions/revoke-others", { method: "POST", body: {} });
  assert.equal(await mine(), 0);
  await yes(A.api, "a");
  const changed = await A.api.request("/auth/password", {
    method: "POST",
    body: { currentPassword: "MarketMessages!2026", newPassword: "MarketMessages!2027" },
  });
  assert.equal(changed.status, 200, JSON.stringify(changed.payload));
  assert.equal(await mine(), 0);
  assert.equal(
    await prisma.pushSubscription.count({ where: { merchantId: B.merchantId } }),
    1,
    "another merchant's phone is his own"
  );
  console.log("merchant-push.integration OK");
} finally {
  await stage.close(world);
}
