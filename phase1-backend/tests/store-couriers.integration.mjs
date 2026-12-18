/**
 * Ideas study ج-10 — the store's own couriers.
 *
 *   1. the merchant keeps a list: a name (unique per store whatever its case and spaces), an
 *      optional phone stored as +964…, and the governorates the courier covers; a bad phone or
 *      an unknown governorate is refused;
 *   2. at handover the suggestions lead with the store's couriers — those covering the order's
 *      governorate (or anywhere) first — then the names typed by hand lately, without repeats;
 *   3. the cash statement carries each courier's phone from the list (null for a hand-typed one);
 *   4. a courier removed from the list leaves the parcels he carried as they were;
 *   5. another store's merchant cannot touch the list.
 *
 * Run: pnpm store-couriers:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `scour-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "store-couriers-test-secret-only-not-for-production"
);

try {
  const merchant = (tag, n) =>
    merchantWithOneStore(request, prisma, {
      testId,
      tag,
      phone: `+96477${String(Date.now() + n).slice(-8)}`,
      password: "StoreCouriersPass!2026",
    });
  const a = await merchant("a", 1);
  const b = await merchant("b", 2);
  const list = `/merchant/stores/${a.slug}/settings/couriers`;
  const add = (body) => request(list, { method: "POST", token: a.token, body });

  // 1. the list, and what it refuses.
  assert.equal((await add({ name: "مندوب", phone: "12" })).status, 422, "a phone that is not one");
  assert.equal((await add({ name: "مندوب", governorates: ["Atlantis"] })).status, 422);
  const basra = await add({ name: "أبو علي", phone: "0770 123 4567", governorates: ["Basra"] });
  assert.equal(basra.status, 201, JSON.stringify(basra.payload));
  assert.equal(basra.payload.courier.phone, "+9647701234567", "stored as E.164");
  const anywhere = await add({ name: "سريع" });
  assert.equal(anywhere.status, 201, JSON.stringify(anywhere.payload));
  assert.deepEqual(anywhere.payload.courier.governorates, [], "no governorate = anywhere");
  const mosul = await add({ name: "مندوب الموصل", governorates: ["Nineveh", "Nineveh"] });
  assert.deepEqual(mosul.payload.courier.governorates, ["Nineveh"], "a repeat is kept once");
  const twin = await add({ name: "  أبو علي " });
  assert.equal(twin.status, 409, "the same name twice");
  assert.equal(twin.payload.error.code, "STORE_COURIER_NAME_TAKEN");
  const listed = await request(list, { token: a.token });
  assert.equal(listed.status, 200, JSON.stringify(listed.payload));
  assert.deepEqual(
    listed.payload.couriers.map((row) => row.name),
    ["أبو علي", "سريع", "مندوب الموصل"]
  );

  // 2. a parcel typed by hand an hour ago, then the suggestions for a Basra order.
  const parcel = (n, courierName, status) =>
    prisma.storeOrder.create({
      data: {
        storeId: a.id,
        orderNumber: `SC-${testId}-${n}`,
        status,
        customerName: "زبون",
        recipientPhone: "+9647800000001",
        shippingGovernorate: "Basra",
        shippingAddressLine1: "شارع 1",
        subtotalIqd: 10_000,
        deliveryFeeIqd: 3_000,
        totalIqd: 13_000,
        courierName,
        handedOverAt: new Date(Date.now() - 3_600_000),
      },
    });
  await parcel(1, "شركة الفهد", "completed");
  const carried = await parcel(2, "أبو علي", "completed");
  const suggest = (query) =>
    request(`/merchant/stores/${a.slug}/orders/couriers${query}`, { token: a.token });
  const forBasra = await suggest("?governorate=Basra");
  assert.equal(forBasra.status, 200, JSON.stringify(forBasra.payload));
  assert.deepEqual(forBasra.payload.couriers, ["أبو علي", "سريع", "مندوب الموصل", "شركة الفهد"]);
  const forMosul = await suggest("?governorate=نينوى");
  assert.deepEqual(forMosul.payload.couriers, ["سريع", "مندوب الموصل", "أبو علي", "شركة الفهد"]);
  const unknown = await suggest("?governorate=Atlantis");
  assert.equal(unknown.status, 200, "an unknown governorate is ignored, not refused");
  // ع-5: the governorate's default courier fills the handover field — the one courier who names
  // it, else the one who covers anywhere; none when the order has no known governorate.
  assert.equal(forBasra.payload.suggested, "أبو علي", "the one who names Basra");
  assert.equal(forMosul.payload.suggested, "مندوب الموصل");
  assert.equal((await suggest("?governorate=Baghdad")).payload.suggested, "سريع", "anywhere");
  assert.equal(unknown.payload.suggested, null, "no known governorate, no default");
  assert.equal((await suggest("")).payload.suggested, null);

  // 3. the cash statement names the phone.
  const statement = await request(`/merchant/stores/${a.slug}/orders/cod-reconciliation`, {
    token: a.token,
  });
  assert.equal(statement.status, 200, JSON.stringify(statement.payload));
  const phoneOf = (name) => statement.payload.couriers.find((row) => row.courierName === name);
  assert.equal(phoneOf("أبو علي")?.phone, "+9647701234567");
  assert.equal(phoneOf("شركة الفهد")?.phone, null, "a hand-typed courier has no phone");

  // 5. another store's merchant.
  const foreign = `/merchant/stores/${a.slug}/settings/couriers/${basra.payload.courier.id}`;
  const intruder = await request(foreign, { method: "DELETE", token: b.token });
  assert.ok([403, 404].includes(intruder.status), `foreign delete: ${intruder.status}`);
  const ownPath = `/merchant/stores/${b.slug}/settings/couriers/${basra.payload.courier.id}`;
  const crossed = await request(ownPath, {
    method: "PUT",
    token: b.token,
    body: { name: "مسروق" },
  });
  assert.equal(crossed.status, 404, "his own store has no such courier");

  // 4. edit, then remove; the parcel keeps its courier.
  const edited = await request(foreign, {
    method: "PUT",
    token: a.token,
    body: { name: "أبو علي", phone: null, governorates: ["Basra", "Maysan"] },
  });
  assert.equal(edited.status, 200, JSON.stringify(edited.payload));
  assert.equal(edited.payload.courier.phone, null);
  assert.equal((await request(foreign, { method: "DELETE", token: a.token })).status, 204);
  const kept = await prisma.storeOrder.findUniqueOrThrow({ where: { id: carried.id } });
  assert.equal(kept.courierName, "أبو علي", "the parcel keeps who carried it");
  assert.equal((await request(foreign, { method: "DELETE", token: a.token })).status, 404);

  console.log("store couriers: list, suggestions by governorate, phone on the statement — passed");
} finally {
  server.close();
  await prisma.$disconnect();
}
