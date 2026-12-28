/**
 * ق-365 — «موثوقيّة الزبون»: a phone's delivery record across the WHOLE platform, for the top plan.
 *
 *   1. A store whose plan does not open it reads `open: false`, and its lookup is refused by name
 *      (403 PLAN_FEATURE_LOCKED). A paid plan opens it (ق-558).
 *   2. The record counts every store's delivery orders for the phone — as the merchant types it,
 *      07… or +964… — and only what is the CUSTOMER's doing: a refusal for a late courier, a
 *      counter sale, and anything a doubted store says (more than half of 20+ refused) are left
 *      out. A return after the hand-over counts only when he changed his mind.
 *   3. The payload is a percentage and counts — no store, no product, no name.
 *   4. Fewer than three delivered-or-refused orders is «new», not a percentage.
 *   5. A bad phone is 422 INVALID_PHONE.
 *   6. Every typed lookup is written down (store, who, phone, where) and spends the day's
 *      allowance; past it, 429 RELIABILITY_DAILY_LIMIT.
 *   7. Beside an order the store received, the record rides the order's page for the top plan and
 *      spends nothing; on another plan it is null.
 *
 * Run: pnpm customer-reliability:test
 */
import { noDaysLeft, planChange } from "./helpers/plan-change.js";
import assert from "node:assert/strict";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `crl${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { merchantWithOneStore } = await import("./helpers/merchant-sign-in.mjs");
const { startTestApi } = await import("./helpers/json-app.mjs");
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "customer-reliability-test-secret-only-not-for-production"
);

try {
  const owner = await platformOwnerToken(request, testId);
  const storeOf = (tag, n) =>
    merchantWithOneStore(request, prisma, {
      testId,
      tag,
      phone: `+9647${n}${String(Date.now()).slice(-8)}`,
      password: "Reliability!2026",
    });
  const [top, other, c, doubted] = [
    await storeOf("top", 1),
    await storeOf("other", 2),
    await storeOf("c", 3),
    await storeOf("doubted", 4),
  ];
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: top.id } });
  const moved = await request(`/platform/merchants/${merchantId}/subscription`, {
    method: "PUT",
    token: owner,
    body: await planChange(prisma, merchantId, { planCode: "pro", paymentReceived: true }),
  });
  assert.equal(moved.status, 200, JSON.stringify(moved.payload));
  const { merchantId: onFree } = await prisma.store.findUniqueOrThrow({ where: { id: other.id } });
  const down = await request(`/platform/merchants/${onFree}/subscription`, {
    ...{ method: "PUT", token: owner },
    body: await planChange(prisma, onFree, { planCode: "free" }),
  });
  assert.equal(down.status, 200, JSON.stringify(down.payload));
  await noDaysLeft(prisma, onFree);

  const phoneX = `+96477${digits}1`;
  const phoneY = `+96477${digits}2`;
  const customers = new Map();
  const customerAt = async (store, phone) => {
    const key = `${store.id}:${phone}`;
    if (!customers.has(key))
      customers.set(
        key,
        await prisma.customer.create({
          data: {
            storeId: store.id,
            fullName: "زبون",
            isGuest: true,
            phone,
            phoneNormalized: phone,
          },
        })
      );
    return customers.get(key);
  };
  let seq = 0;
  /** An order and its events: `path` is [from, to, reason?] steps, the last one its status. */
  const placed = async (store, phone, path, source = "storefront") => {
    seq += 1;
    const customer = await customerAt(store, phone);
    const order = await prisma.storeOrder.create({
      data: {
        storeId: store.id,
        customerId: customer.id,
        orderNumber: `${testId}-${seq}`,
        status: path.length ? path.at(-1)[1] : "new",
        source,
        customerName: "زبون",
        subtotalIqd: 10000,
        totalIqd: 10000,
      },
    });
    for (const [fromStatus, toStatus, reasonCode] of path)
      await prisma.orderStatusEvent.create({
        data: {
          storeId: store.id,
          orderId: order.id,
          fromStatus,
          toStatus,
          actorKind: "system",
          reasonCode: reasonCode ?? null,
        },
      });
    return order;
  };
  const taken = [["out_for_delivery", "completed"]];
  const refused = (reason) => [["out_for_delivery", "returned", reason]];

  // Phone X: at «other» 3 taken (one later returned, changed his mind), 1 refused at the door,
  // 1 back for a late courier (not his doing); at «c» 1 taken, 1 unreachable, 1 counter sale; at
  // the doubted store, 1 refusal nobody should believe. 9 orders count (the counter sale does
  // not), 4 taken, 2 refused → 67%.
  await placed(other, phoneX, taken);
  await placed(other, phoneX, taken);
  await placed(other, phoneX, [...taken, ["completed", "returned", "changed_mind"]]);
  await placed(other, phoneX, refused("refused_at_door"));
  await placed(other, phoneX, refused("late_delivery"));
  await placed(c, phoneX, taken);
  await placed(c, phoneX, refused("unreachable"));
  await placed(c, phoneX, [["new", "completed"]], "pos");
  await placed(doubted, phoneX, refused("refused_at_door"));
  for (let i = 0; i < 24; i += 1)
    await placed(
      doubted,
      `+96478${digits}${String(i).padStart(2, "0")}`.slice(0, 14),
      i < 14 ? refused("refused_at_door") : taken
    );
  const atTop = await placed(top, phoneX, []); // the order the top store just received
  const xRecord = {
    rated: true,
    receivedPercent: 67,
    level: "caution",
    orders: 9,
    delivered: 4,
    refused: 2,
    returnedAfter: 1,
  };
  // Phone Y: two taken — not enough to rate.
  await placed(other, phoneY, taken);
  await placed(c, phoneY, taken);

  const at = (store, path = "") => `/merchant/stores/${store.slug}/customer-reliability${path}`;
  const lookUp = (store, phone, source) =>
    request(at(store, "/lookups"), {
      method: "POST",
      token: store.token,
      body: { phone, ...(source ? { source } : {}) },
    });
  const code = (answer) => answer.payload.error?.code;

  // ---------- 1. the plan opens it ----------
  const shut = await request(at(other), { token: other.token });
  assert.equal(shut.status, 200, JSON.stringify(shut.payload));
  assert.equal(shut.payload.open, false);
  const locked = await lookUp(other, phoneX);
  assert.equal(locked.status, 403, JSON.stringify(locked.payload));
  assert.equal(code(locked), "PLAN_FEATURE_LOCKED");
  const openView = await request(at(top), { token: top.token });
  assert.deepEqual(
    [openView.payload.open, openView.payload.dailyLimit, openView.payload.minRated],
    [true, 100, 3]
  );

  // ---------- 2 & 3. the record, as typed ----------
  const local = `0${phoneX.slice(4)}`;
  const found = await lookUp(top, local);
  assert.equal(found.status, 200, JSON.stringify(found.payload));
  assert.deepEqual(found.payload.record, xRecord);
  assert.equal(found.payload.remainingToday, 99);
  assert.deepEqual(Object.keys(found.payload).sort(), ["record", "remainingToday"]);

  // ---------- 4. too little to rate ----------
  const fresh = await lookUp(top, phoneY, "manual_order");
  assert.equal(fresh.status, 200, JSON.stringify(fresh.payload));
  assert.deepEqual(fresh.payload.record, {
    rated: false,
    receivedPercent: null,
    level: null,
    orders: 2,
    delivered: 2,
    refused: 0,
    returnedAfter: 0,
  });

  // ---------- 5. a bad phone ----------
  const bad = await lookUp(top, "12");
  assert.equal(bad.status, 422, JSON.stringify(bad.payload));
  assert.equal(code(bad), "INVALID_PHONE");

  // ---------- 6. written down, and limited ----------
  const log = await prisma.customerReliabilityLookup.findMany({
    where: { storeId: top.id },
    orderBy: { createdAt: "asc" },
  });
  assert.deepEqual(
    log.map((row) => [row.phoneNormalized, row.source, row.actorKind, row.actorId]),
    [
      [phoneX, "lookup", "merchant", merchantId],
      [phoneY, "manual_order", "merchant", merchantId],
    ]
  );
  await prisma.customerReliabilityLookup.createMany({
    data: Array.from({ length: 98 }, () => ({
      storeId: top.id,
      actorKind: "merchant",
      actorId: merchantId,
      phoneNormalized: phoneY,
      source: "lookup",
    })),
  });
  const over = await lookUp(top, phoneX);
  assert.equal(over.status, 429, JSON.stringify(over.payload));
  assert.equal(code(over), "RELIABILITY_DAILY_LIMIT");
  assert.equal(await prisma.customerReliabilityLookup.count({ where: { storeId: top.id } }), 100);

  // ---------- 7. beside a received order ----------
  const page = await request(`/merchant/stores/${top.slug}/orders/${atTop.id}`, {
    token: top.token,
  });
  assert.equal(page.status, 200, JSON.stringify(page.payload));
  assert.deepEqual(page.payload.order.reliability, xRecord);
  assert.equal(await prisma.customerReliabilityLookup.count({ where: { storeId: top.id } }), 100);
  const elsewhere = await placed(other, phoneX, []);
  const otherPage = await request(`/merchant/stores/${other.slug}/orders/${elsewhere.id}`, {
    token: other.token,
  });
  assert.equal(otherPage.payload.order.reliability, null);
  console.log("customer-reliability: ok");
} finally {
  server.close();
  await prisma.$disconnect();
}
