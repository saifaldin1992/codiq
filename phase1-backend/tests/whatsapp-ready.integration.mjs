/**
 * ق-552 — ready messages that a person sends from his own WhatsApp, written by the server:
 *
 *   1. off: the order's panel has its three messages, a new one is refused, and nothing else is
 *      offered to anyone; the market's order page has the link it had, now from the server;
 *   2. on for one store: «ما جاوب على الهاتف» to the customer, with his order's number; another
 *      store has none of it;
 *   3. the customer's own side: his order's page and the tracking page carry a link to his store,
 *      naming his order; a store that wrote no number gives none;
 *   4. the courier: number, store, customer, phones, address, landmark, and the money to take — to
 *      his own number, or to whom the sender picks when the list has none; a paid order says so;
 *      none for a pick-up or an order that is over;
 *   5. only who sees the orders reads it; each opening is written with who opened it, and what the
 *      server wrote; it goes when the customer is forgotten; no store reaches another's order.
 *
 * Run: pnpm whatsapp:ready
 */
import assert from "node:assert/strict";
import { startTestApi } from "./helpers/json-app.mjs";
import { jsonRequest } from "./helpers/json-request.mjs";
import { messagingWorld } from "./helpers/messaging-world.mjs";
import { storefrontBuyer } from "./helpers/storefront-buyer.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
const testId = `waready${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { prisma, server, base } = await startTestApi("whatsapp-ready-test-secret-only");
const world = await messagingWorld({ prisma, base, testId, digits });
const { A, B, staffA, staffNoCode, shopper, buy, client } = world;

/** A ready link, opened: whose number it is, and what is written in it. */
const read = (url) => {
  const { origin, pathname, searchParams } = new URL(url);
  assert.equal(origin, "https://wa.me");
  return { to: pathname.slice(1), text: searchParams.get("text") };
};
const STORE_NUMBER = "+9647712340000";

try {
  const owner = await world.platformOwner();
  await prisma.featureFlagRule.deleteMany({ where: { flag: { code: "whatsapp_ready_messages" } } });
  await prisma.store.updateMany({
    where: { id: { in: [A.store.id, B.store.id] } },
    data: { supportWhatsapp: STORE_NUMBER },
  });
  const orderA = await buy(shopper, A);
  const orderB = await buy(shopper, B);
  const buyer = storefrontBuyer({
    ...{ request: jsonRequest(base), prisma, base, slug: A.store.slug, testId },
    password: "ReadyWords!2026",
  });
  const member = await buyer.shopper(3);
  await buyer.add(member, A.product.id, undefined, 1);
  const placed = await buyer.pay(member);
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  const own = placed.payload.order;

  const panelPath = (m, id) => `/merchant/stores/${m.store.slug}/orders/${id}/whatsapp`;
  const panel = async (m, id, api = m.api) => {
    const answer = await api.request(panelPath(m, id));
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload;
  };
  const press = (m, id, templateKey, api = m.api) =>
    api.request(`${panelPath(m, id)}/sends`, { method: "POST", body: { templateKey } });
  const keysOf = ({ templates }) => templates.map(({ key }) => key);
  const his = client(member.token);
  const seenByHim = async () =>
    (await his.request(`/store/${A.store.slug}/account/orders/${own.id}`)).payload;
  const { recipientPhone } = await prisma.storeOrder.findUniqueOrThrow({ where: { id: own.id } });
  const tracked = async () => {
    const answer = await client().request(`/store/${A.store.slug}/orders/track`, {
      method: "POST",
      body: { orderNumber: own.orderNumber, phone: recipientPhone },
    });
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload;
  };
  const inMarket = async (id) =>
    (await shopper.api.request(`/market/orders/${id}`)).payload.order.whatsappUrl;

  // 1 ─ off
  const three = ["orderCreated", "courierDispatched", "orderCompleted"];
  const before = await panel(A, orderA.id);
  assert.deepEqual(keysOf(before), three, "1: the three messages it has");
  assert.equal(before.courier, null);
  assert.equal((await press(A, orderA.id, "noAnswer")).status, 422, "1: and no other");
  assert.equal((await press(A, orderA.id, "courierParcel")).status, 422);
  assert.equal((await seenByHim()).whatsappUrl, null);
  assert.equal((await tracked()).whatsappUrl, null);
  assert.deepEqual(read(await inMarket(orderA.id)), {
    to: STORE_NUMBER.slice(1),
    text: `مرحباً، بخصوص الطلب رقم ${orderA.orderNumber}`,
  });

  // 2 ─ on for one store
  const { flags } = (await owner.request("/platform/feature-flags")).payload;
  assert.equal(flags.find(({ code }) => code === "whatsapp_ready_messages")?.enabledDefault, false);
  const opened = await owner.request("/platform/feature-flags/whatsapp_ready_messages/rules", {
    method: "POST",
    body: { scope: "store", enabled: true, storeSlug: A.store.slug },
  });
  assert.equal(opened.status, 201, JSON.stringify(opened.payload));
  const now = await panel(A, orderA.id);
  assert.deepEqual(keysOf(now), [...three, "noAnswer"]);
  const unheard = now.templates.at(-1);
  assert.equal(unheard.label, "لم يجب على الهاتف");
  const { to, text } = read(unheard.waUrl);
  assert.equal(`+${to}`, now.recipientPhone, "2: to the customer's own number");
  assert.equal(text, unheard.body);
  assert.ok(text.includes(orderA.orderNumber) && text.includes(A.store.name), text);
  assert.ok(!text.includes("{{"));
  assert.deepEqual(keysOf(await panel(B, orderB.id)), three, "2: the other store has none of it");
  assert.equal((await press(B, orderB.id, "noAnswer")).status, 422);
  const told = await press(A, orderA.id, "noAnswer");
  assert.equal(told.status, 201, JSON.stringify(told.payload));

  // 3 ─ the customer writes to his store
  const words = `مرحباً، بخصوص الطلب رقم ${own.orderNumber}`;
  const toStore = { to: STORE_NUMBER.slice(1), text: words };
  assert.deepEqual(read((await seenByHim()).whatsappUrl), toStore);
  assert.deepEqual(read((await tracked()).whatsappUrl), toStore);
  await prisma.store.update({ where: { id: A.store.id }, data: { supportWhatsapp: null } });
  assert.equal((await seenByHim()).whatsappUrl, null, "3: no number, no link");
  assert.equal(await inMarket(orderA.id), null);

  // 4 ─ the courier
  const change = (id, data) => prisma.storeOrder.update({ where: { id }, data });
  await change(own.id, {
    ...{ customerName: "زينب كاظم", secondPhone: "+9647809998877", courierName: "شركة البرق" },
    ...{ shippingGovernorate: "Baghdad", shippingAddressLine1: "الكرادة، شارع 62" },
    ...{ shippingAddressLine2: "دار 4", shippingLandmark: "قرب جامع الرحمن" },
    ...{ subtotalIqd: 40000, deliveryFeeIqd: 5000, totalIqd: 45000 },
  });
  const unlisted = (await panel(A, own.id)).courier;
  assert.equal(unlisted.name, "شركة البرق");
  assert.equal(read(unlisted.waUrl).to, "", "4: he picks whom to send it to");
  const listed = await A.api.request(`/merchant/stores/${A.store.slug}/settings/couriers`, {
    method: "POST",
    body: { name: "شركة البرق", phone: "07701112233", governorates: [] },
  });
  assert.equal(listed.status, 201, JSON.stringify(listed.payload));
  const parcel = read((await panel(A, own.id)).courier.waUrl);
  assert.equal(parcel.to, "9647701112233", "4: to the number the store wrote for him");
  for (const part of [
    ...[own.orderNumber, A.store.name, "زينب كاظم", recipientPhone, "+9647809998877"],
    ...["بغداد", "الكرادة، شارع 62", "دار 4", "قرب جامع الرحمن", "45,000 د.ع"],
  ])
    assert.ok(parcel.text.includes(part), `4: «${part}» in ${parcel.text}`);
  await change(own.id, { paymentStatus: "paid" });
  const paid = read((await panel(A, own.id)).courier.waUrl).text;
  assert.ok(paid.includes("مدفوع") && !paid.includes("د.ع"), paid);
  await change(own.id, { fulfilment: "pickup", deliveryFeeIqd: 0, totalIqd: 40000 });
  assert.equal((await panel(A, own.id)).courier, null, "4: nobody carries a pick-up");
  assert.equal((await press(A, own.id, "courierParcel")).status, 422);
  await change(own.id, { fulfilment: "delivery", status: "completed" });
  assert.equal((await panel(A, own.id)).courier, null, "4: nor an order that has arrived");
  await change(own.id, { status: "processing" });

  // 5 ─ who, and what is kept
  const handed = await press(A, own.id, "courierParcel", staffNoCode);
  assert.equal(handed.status, 201, JSON.stringify(handed.payload));
  const [latest] = (await panel(A, own.id)).sends;
  assert.deepEqual(
    [latest.templateKey, latest.label, latest.actorKind, latest.actorName],
    ["courierParcel", "بيانات الطلب للمندوب", "staff", "موظف"]
  );
  const kept = () => prisma.orderWhatsappSend.findUniqueOrThrow({ where: { id: latest.id } });
  assert.deepEqual(
    [(await kept()).recipientPhone, (await kept()).messageBody],
    ["+9647701112233", read((await panel(A, own.id)).courier.waUrl).text]
  );
  const membership = await prisma.storeStaffMembership.findFirstOrThrow({
    where: { storeId: A.store.id, staff: { email: `${testId}.staffa@codiq.test` } },
  });
  const deny = async (...codes) => {
    const denied = await A.api.request(
      `/merchant/stores/${A.store.slug}/team/${membership.id}/overrides`,
      {
        method: "PUT",
        body: { overrides: codes.map((code) => ({ permissionCode: code, effect: "deny" })) },
      }
    );
    assert.equal(denied.status, 200, JSON.stringify(denied.payload));
  };
  await deny("orders.update");
  const reader = await panel(A, own.id, staffA);
  assert.equal(reader.courier, null, "5: who cannot write the log is not handed the message");
  await deny("orders.view", "orders.update");
  assert.equal((await staffA.request(panelPath(A, own.id))).status, 403, "5: who sees no orders");
  assert.equal((await B.api.request(panelPath(B, own.id))).status, 404, "5: another store's");
  assert.equal((await press(B, own.id, "courierParcel")).status, 404);
  const { forgetCustomers } = await import("../src/modules/customer-erasure/forget-customers.ts");
  const { customerId } = await prisma.storeOrder.findUniqueOrThrow({ where: { id: own.id } });
  await prisma.$transaction((tx) => forgetCustomers(tx, [customerId]));
  assert.deepEqual([(await kept()).recipientPhone, (await kept()).messageBody], [null, null]);

  console.log(JSON.stringify({ suite: "whatsapp-ready", status: "passed" }));
} finally {
  await world.unlist();
  await prisma.$disconnect();
  server.close();
}
