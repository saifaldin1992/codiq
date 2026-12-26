/**
 * ق-246 — the parcel after it leaves the shelf: handover, manifest, cash.
 *
 * The platform is cash-on-delivery through courier companies, and until this
 * batch it recorded nothing about a parcel once it left: not who took it, not
 * its waybill, not when, not whether its cash came back. The merchant
 * reconciled with the courier from a paper notebook.
 *
 * WHAT IS ASSERTED:
 *   1. the «قيد التوصيل» transition records courier, tracking and the moment
 *   2. a later correction keeps the moment and bumps the version (two tabs)
 *   3. the courier list is the store's own spellings, most used first
 *   4. the manifest CSV: BOM, header, one row per parcel in the window, the
 *      cash to collect — and NEVER another store's parcel
 *   5. reconciliation arithmetic: delivered = collected, returned = nothing,
 *      marked-received moves outstanding to zero; per courier and in total
 *   6. marking is idempotent, refuses undelivered orders, and is tenant-bound
 *
 * Run: pnpm delivery:test
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.js";

const testId = `delivery-${Date.now()}`;
const suffix = String(Date.now()).slice(-8);
process.env.SESSION_JWT_SECRET = "delivery-test-secret-only-not-for-production";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const testDatabaseUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = testDatabaseUrl;
process.env.CODIQ_POSTGRES_URL = testDatabaseUrl;

const { createApp } = await import("../src/http/app.ts");
const { prisma } = await import("../src/db/prisma.ts");
await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");

const app = createApp();
const server = app.listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
process.on("exit", () => {
  try {
    server.close();
  } catch {
    /* already closed */
  }
});

async function request(path, { method = "GET", body, token } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      origin: base,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  // response.text() strips a leading UTF-8 BOM per the encoding spec, so the
  // CSV assertions read the raw bytes and decode by hand (as phase20b3 does).
  const bytes = Buffer.from(await response.arrayBuffer());
  const text = bytes.toString("utf8");
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }
  return { status: response.status, payload, text, bytes, headers: response.headers };
}

const summary = {};
try {
  // ── two merchants, two stores: the second exists to prove the walls ──────
  const password = "DeliveryPass123!";
  const registerA = await registerMerchantDirect({
    ownerName: "صاحب المتجر",
    businessName: "متجر التوصيل ألف",
    phone: `+96475${suffix}`,
    email: `${testId}.a@codiq.test`,
    password,
  });
  const registerB = await registerMerchantDirect({
    ownerName: "صاحب المتجر",
    businessName: "متجر التوصيل باء",
    phone: `+96476${suffix}`,
    email: `${testId}.b@codiq.test`,
    password,
  });
  assert.equal(registerA.status, 201, JSON.stringify(registerA.payload));
  assert.equal(registerB.status, 201, JSON.stringify(registerB.payload));
  const storeA = await prisma.store.create({
    data: {
      merchantId: registerA.payload.account.id,
      name: "متجر التوصيل ألف",
      slug: `${testId}-a`,
      defaultSubdomain: `${testId}-a`,
    },
  });
  const storeB = await prisma.store.create({
    data: {
      merchantId: registerB.payload.account.id,
      name: "متجر التوصيل باء",
      slug: `${testId}-b`,
      defaultSubdomain: `${testId}-b`,
    },
  });
  const tokenA = (
    await request("/auth/merchant/login", {
      method: "POST",
      body: { identifier: `${testId}.a@codiq.test`, password },
    })
  ).payload.accessToken;
  const tokenB = (
    await request("/auth/merchant/login", {
      method: "POST",
      body: { identifier: `${testId}.b@codiq.test`, password },
    })
  ).payload.accessToken;
  assert.ok(tokenA && tokenB, "both merchants sign in");

  const ordersA = `/merchant/stores/${storeA.slug}/orders`;
  const ordersB = `/merchant/stores/${storeB.slug}/orders`;
  const order = (storeId, tag, extra = {}) =>
    prisma.storeOrder.create({
      data: {
        storeId,
        orderNumber: `DLV-${tag}`,
        status: "preparation",
        customerName: `زبون ${tag}`,
        recipientPhone: `+96477${tag.padStart(7, "0")}`,
        shippingGovernorate: "Baghdad",
        shippingAddressLine1: "شارع التوصيل",
        subtotalIqd: 40000,
        deliveryFeeIqd: 5000,
        totalIqd: 45000,
        paymentStatus: "unpaid",
        source: "storefront",
        ...extra,
      },
      select: { id: true, version: true },
    });
  const status = (token, path, orderId, toStatus, expectedVersion, extra = {}) =>
    request(`${path}/${orderId}/status`, {
      token,
      method: "POST",
      body: { toStatus, expectedVersion, returnReason: "other", ...extra }, // ق-365
    });

  // ============================================================
  // 1. The handover is recorded at the transition that IS the handover.
  // ============================================================
  const first = await order(storeA.id, "1001");
  const handed = await status(tokenA, ordersA, first.id, "out_for_delivery", first.version, {
    courierName: "  شركة الفهد  ",
    trackingNumber: "FHD-77",
  });
  assert.equal(handed.status, 200, JSON.stringify(handed.payload));
  assert.equal(handed.payload.order.status, "out_for_delivery");
  assert.equal(handed.payload.order.courierName, "شركة الفهد", "the courier is recorded, trimmed");
  assert.equal(handed.payload.order.trackingNumber, "FHD-77");
  assert.ok(handed.payload.order.handedOverAt, "…and the moment it left is stamped");
  assert.equal(handed.payload.order.codCollectedAt, null, "no cash has come back yet");
  const handedAt = handed.payload.order.handedOverAt;
  summary.handoverAtTransition =
    "out_for_delivery carries courierName + trackingNumber and stamps handedOverAt";

  // A transition that names no courier stamps nothing — the field records facts,
  // and «I do not know yet» is a fact too.
  const plain = await order(storeA.id, "1002");
  const plainHanded = await status(tokenA, ordersA, plain.id, "out_for_delivery", plain.version);
  assert.equal(plainHanded.status, 200);
  assert.equal(plainHanded.payload.order.courierName, null);
  assert.equal(
    plainHanded.payload.order.handedOverAt,
    null,
    "no courier named → no handover stamped"
  );

  // ============================================================
  // 2. A correction keeps the moment and guards against the other tab.
  // ============================================================
  const stale = await request(`${ordersA}/${first.id}/delivery`, {
    token: tokenA,
    method: "PATCH",
    body: { trackingNumber: "FHD-78", expectedVersion: first.version },
  });
  assert.equal(
    stale.status,
    409,
    "the transition bumped the version; a tab that did not see it is refused"
  );
  assert.equal(stale.payload.error.code, "ORDER_VERSION_CONFLICT");
  const corrected = await request(`${ordersA}/${first.id}/delivery`, {
    token: tokenA,
    method: "PATCH",
    body: { trackingNumber: "FHD-78", expectedVersion: handed.payload.order.version },
  });
  assert.equal(corrected.status, 200, JSON.stringify(corrected.payload));
  assert.equal(corrected.payload.order.trackingNumber, "FHD-78");
  assert.equal(corrected.payload.order.courierName, "شركة الفهد", "an unnamed field is left alone");
  assert.equal(
    corrected.payload.order.handedOverAt,
    handedAt,
    "the original moment survives a correction"
  );
  // Naming a courier on the un-named parcel IS its handover.
  const named = await request(`${ordersA}/${plain.id}/delivery`, {
    token: tokenA,
    method: "PATCH",
    body: { courierName: "توصيل سريع", expectedVersion: plainHanded.payload.order.version },
  });
  assert.equal(named.status, 200, JSON.stringify(named.payload));
  assert.ok(named.payload.order.handedOverAt, "naming the courier afterwards stamps the handover");
  // Too early is refused: a courier on a `new` order is a plan, not a fact.
  const early = await order(storeA.id, "1003", { status: "new" });
  const tooEarly = await request(`${ordersA}/${early.id}/delivery`, {
    token: tokenA,
    method: "PATCH",
    body: { courierName: "شركة الفهد", expectedVersion: early.version },
  });
  assert.equal(tooEarly.status, 422);
  assert.equal(tooEarly.payload.error.code, "DELIVERY_NOT_APPLICABLE");
  // And never across the wall.
  const crossWall = await request(`${ordersB}/${first.id}/delivery`, {
    token: tokenB,
    method: "PATCH",
    body: { courierName: "x", expectedVersion: 1 },
  });
  assert.equal(
    crossWall.status,
    404,
    "store B cannot touch store A's parcel — a plain 404, not a hint"
  );
  summary.correction =
    "PATCH keeps handedOverAt, honours expectedVersion, refuses pre-handover statuses and other tenants";

  // ============================================================
  // 3. The courier list is the store's own spellings.
  // ============================================================
  const second = await order(storeA.id, "1004");
  await status(tokenA, ordersA, second.id, "out_for_delivery", second.version, {
    courierName: "شركة الفهد",
  });
  const couriers = await request(`${ordersA}/couriers`, { token: tokenA });
  assert.equal(couriers.status, 200, JSON.stringify(couriers.payload));
  assert.deepEqual(
    couriers.payload.couriers,
    ["شركة الفهد", "توصيل سريع"],
    "most used first, the store's own spelling, nothing from store B"
  );
  const couriersB = await request(`${ordersB}/couriers`, { token: tokenB });
  assert.deepEqual(
    couriersB.payload.couriers,
    [],
    "store B has handed nothing over and sees nothing of A"
  );
  summary.courierList = "own spellings, most used first, tenant-bound";

  // ============================================================
  // 4. The manifest — what the courier's system ingests.
  // ============================================================
  const parcelB = await order(storeB.id, "2001");
  await status(tokenB, ordersB, parcelB.id, "out_for_delivery", parcelB.version, {
    courierName: "شركة الفهد",
    trackingNumber: "B-1",
  });
  const manifest = await request(
    `${ordersA}/manifest.csv?courier=${encodeURIComponent("شركة الفهد")}`,
    { token: tokenA }
  );
  assert.equal(manifest.status, 200);
  assert.match(manifest.headers.get("content-type") ?? "", /text\/csv/);
  assert.deepEqual(
    [...manifest.bytes.subarray(0, 3)],
    [0xef, 0xbb, 0xbf],
    "BOM first — Excel in Arabic Windows reads UTF-8 only with it"
  );
  const lines = manifest.text
    .replace(/^\uFEFF/, "")
    .trim()
    .split(/\r?\n/);
  assert.equal(
    lines[0],
    "order_number,handed_over_at,courier_name,tracking_number,customer_name,recipient_phone,shipping_governorate,shipping_address_line1,shipping_address_line2,cod_amount_iqd,status,customer_note,shipping_landmark,second_phone"
  );
  assert.equal(
    lines.length - 1,
    2,
    `two parcels went to this courier from this store (DLV-1001, DLV-1004): ${manifest.text}`
  );
  assert.ok(
    lines.some(
      (line) => line.includes("DLV-1001") && line.includes("FHD-78") && line.includes(",45000,")
    ),
    "the row carries the corrected waybill and the cash to collect"
  );
  // ق-514: a person at the courier's reads it: where to and how it stands are in Arabic.
  const columns = lines[0].split(",");
  for (const row of lines.slice(1).map((line) => line.split(",")))
    for (const column of ["shipping_governorate", "status"])
      assert.doesNotMatch(row[columns.indexOf(column)], /[a-z]/i, `${column}: ${row}`);
  assert.ok(
    !manifest.text.includes("DLV-2001"),
    "store B's parcel with the SAME courier is not in store A's manifest"
  );
  assert.ok(!manifest.text.includes("DLV-1002"), "the other courier's parcel is filtered out");
  const allCouriers = await request(`${ordersA}/manifest.csv`, { token: tokenA });
  assert.equal(
    allCouriers.text
      .replace(/^\uFEFF/, "")
      .trim()
      .split(/\r?\n/).length - 1,
    3,
    "without a courier filter: every parcel handed over in the window"
  );
  const badWindow = await request(
    `${ordersA}/manifest.csv?from=2026-01-01T00:00:00Z&to=2026-12-31T00:00:00Z`,
    { token: tokenA }
  );
  assert.equal(badWindow.status, 422, "a year is a report nobody prints — the window is bounded");
  summary.manifest =
    "BOM + header + one row per parcel, courier-filtered, window-bounded, tenant-bound";

  // ============================================================
  // 5. Reconciliation arithmetic.
  // ============================================================
  // DLV-1001 delivered (45,000 collected by the courier), DLV-1004 returned
  // (nothing collected), DLV-1002 still in transit with the other courier.
  const delivered = await status(
    tokenA,
    ordersA,
    first.id,
    "completed",
    corrected.payload.order.version
  );
  assert.equal(delivered.status, 200, JSON.stringify(delivered.payload));
  const returned = await status(
    tokenA,
    ordersA,
    second.id,
    "returned",
    (
      await prisma.storeOrder.findUniqueOrThrow({
        where: { id: second.id },
        select: { version: true },
      })
    ).version
  );
  assert.equal(returned.status, 200, JSON.stringify(returned.payload));
  const before = await request(`${ordersA}/cod-reconciliation`, { token: tokenA });
  assert.equal(
    before.payload.outstandingTotal,
    before.payload.outstanding.length,
    "below the 200 cap the outstanding list is whole, and outstandingTotal says so"
  );
  assert.equal(before.status, 200, JSON.stringify(before.payload));
  const fahd = before.payload.couriers.find((row) => row.courierName === "شركة الفهد");
  assert.ok(fahd, "the courier appears");
  assert.deepEqual(
    {
      handedOver: fahd.handedOver,
      delivered: fahd.delivered,
      returned: fahd.returned,
      inTransit: fahd.inTransit,
      collectedIqd: fahd.collectedIqd,
      receivedIqd: fahd.receivedIqd,
      outstandingIqd: fahd.outstandingIqd,
    },
    {
      handedOver: 2,
      delivered: 1,
      returned: 1,
      inTransit: 0,
      collectedIqd: 45000,
      receivedIqd: 0,
      outstandingIqd: 45000,
    },
    "delivered counts its cash, returned counts nothing, and all of it is outstanding until the merchant says otherwise"
  );
  const quick = before.payload.couriers.find((row) => row.courierName === "توصيل سريع");
  assert.deepEqual(
    { inTransit: quick.inTransit, collectedIqd: quick.collectedIqd },
    { inTransit: 1, collectedIqd: 0 },
    "in transit is neither collected nor outstanding"
  );
  assert.equal(before.payload.totals.outstandingIqd, 45000);
  assert.deepEqual(
    before.payload.outstanding.map((row) => row.orderNumber),
    ["DLV-1001"],
    "the outstanding list names the delivered, unmarked parcel"
  );
  summary.reconciliation =
    "delivered → collected & outstanding; returned → 0; in transit → 0; totals and the outstanding list agree";

  // ============================================================
  // 6. Marking cash received: idempotent, delivered-only, tenant-bound.
  // ============================================================
  const marked = await request(`${ordersA}/cod-collected`, {
    token: tokenA,
    method: "POST",
    body: { orderIds: [first.id, second.id, plain.id] },
  });
  assert.equal(marked.status, 200, JSON.stringify(marked.payload));
  assert.deepEqual(
    marked.payload,
    { requested: 3, marked: 1 },
    "only the delivered parcel is marked — the returned and in-transit ones cannot have cash to receive"
  );
  const again = await request(`${ordersA}/cod-collected`, {
    token: tokenA,
    method: "POST",
    body: { orderIds: [first.id] },
  });
  assert.deepEqual(
    again.payload,
    { requested: 1, marked: 0 },
    "marking twice marks nothing the second time"
  );
  const fromB = await request(`${ordersB}/cod-collected`, {
    token: tokenB,
    method: "POST",
    body: { orderIds: [first.id] },
  });
  assert.deepEqual(
    fromB.payload,
    { requested: 1, marked: 0 },
    "store B cannot mark store A's cash — silently zero, no hint that the id exists"
  );
  const after = await request(`${ordersA}/cod-reconciliation`, { token: tokenA });
  const fahdAfter = after.payload.couriers.find((row) => row.courierName === "شركة الفهد");
  assert.deepEqual(
    { receivedIqd: fahdAfter.receivedIqd, outstandingIqd: fahdAfter.outstandingIqd },
    { receivedIqd: 45000, outstandingIqd: 0 },
    "the money moved from outstanding to received"
  );
  assert.deepEqual(after.payload.outstanding, [], "…and nothing is outstanding with this courier");
  const readOnly = await request(`${ordersA}/cod-collected`, {
    token: tokenA,
    method: "POST",
    body: { orderIds: [] },
  });
  assert.equal(readOnly.status, 422, "an empty batch is a 422, not a silent success");
  summary.markCollected = "idempotent, delivered-only, tenant-bound, empty batch refused";

  // ============================================================
  // Review batch 4, م-٢: the cash at the door is what is still owed, not the order total.
  // A card (or partner) order is paid before it leaves; an instalment plan pays the goods
  // and leaves only the delivery fee. The manifest told the courier to collect 45,000 from
  // both — the shopper who already paid was asked to pay again.
  // ============================================================
  const prepaidCourier = "ناقل الدفع المسبق";
  const handedOverAt = new Date();
  for (const [tag, paymentMethodCode, paymentStatus] of [
    ["1101", "market_card", "paid"],
    ["1102", "market_instalments", "instalments"],
    // Review batch 12: the line that zeroes a refunded order's cash could be removed with every
    // suite green — the courier would have collected the full price from a refunded shopper.
    ["1103", "market_card", "refunded"],
  ]) {
    await order(storeA.id, tag, {
      status: "completed",
      courierName: prepaidCourier,
      handedOverAt,
      paymentMethodCode,
      paymentStatus,
    });
  }
  // ق-408: a delivered cash order says «paid», and what the door brought stays on the page.
  const paidAtDoor = "ناقل النقد";
  await order(storeA.id, "1104", {
    status: "completed",
    courierName: paidAtDoor,
    handedOverAt,
    paymentStatus: "paid",
  });
  const paidPage = await request(
    `${ordersA}/cod-reconciliation?courier=${encodeURIComponent(paidAtDoor)}`,
    { token: tokenA }
  );
  assert.deepEqual(
    [paidPage.payload.totals.collectedIqd, paidPage.payload.outstanding.map((row) => row.codIqd)],
    [45000, [45000]],
    "ق-408: the courier owes the cash of a delivered order until the merchant marks it"
  );
  const prepaidManifest = await request(
    `${ordersA}/manifest.csv?courier=${encodeURIComponent(prepaidCourier)}`,
    { token: tokenA }
  );
  const cashFor = (orderNumber) =>
    prepaidManifest.text
      .split(/\r?\n/)
      .find((line) => line.startsWith(orderNumber))
      ?.split(",")[9];
  assert.deepEqual(
    {
      card: cashFor("DLV-1101"),
      instalments: cashFor("DLV-1102"),
      refunded: cashFor("DLV-1103"),
    },
    { card: "0", instalments: "5000", refunded: "0" },
    "paid or refunded → nothing to collect; instalments → the delivery fee alone"
  );
  const prepaidReconciliation = await request(
    `${ordersA}/cod-reconciliation?courier=${encodeURIComponent(prepaidCourier)}`,
    { token: tokenA }
  );
  const prepaidRow = prepaidReconciliation.payload.couriers[0];
  assert.deepEqual(
    { delivered: prepaidRow.delivered, collectedIqd: prepaidRow.collectedIqd },
    { delivered: 3, collectedIqd: 5000 },
    "the courier owes the merchant the cash he collected — 5,000, not 90,000"
  );
  assert.deepEqual(
    prepaidReconciliation.payload.outstanding.map((row) => [row.orderNumber, row.codIqd]),
    [["DLV-1102", 5000]],
    "an order with nothing to collect is not outstanding"
  );
  summary.prepaidCash =
    "paid → 0, instalments → delivery fee, in the manifest and the reconciliation";

  // ق-408: what each company holds NOW, whatever the window on screen — a parcel of last season
  // is still its debt; one the merchant marked received is not.
  const slowCourier = "ناقل قديم";
  const longAgo = new Date(Date.now() - 90 * 86_400_000);
  const collected = { status: "completed", courierName: slowCourier, handedOverAt: longAgo };
  await order(storeA.id, "1105", collected);
  await order(storeA.id, "1106", {
    ...collected,
    handedOverAt,
    receivedIqd: 15000,
    receivedMethod: "zaincash",
  });
  await order(storeA.id, "1107", { ...collected, codCollectedAt: new Date() });
  await order(storeA.id, "1108", { ...collected, status: "returned" });
  const holding = await request(`${ordersA}/cod-reconciliation`, { token: tokenA });
  const slow = holding.payload.heldNow.find((row) => row.courierName === slowCourier);
  assert.deepEqual(
    [slow.heldIqd, new Date(slow.since).valueOf()],
    [45000 + 30000, longAgo.valueOf()],
    "both parcels, less what he was already paid, since the oldest"
  );
  const windowed = holding.payload.couriers.find((row) => row.courierName === slowCourier);
  assert.equal(windowed.outstandingIqd, 30000, "the window shows its own parcels only");
  assert.ok(
    holding.payload.heldNow.every((row) => row.heldIqd > 0),
    "a company that holds nothing is not listed"
  );
  summary.heldNow = "per courier, all time, unmarked cash only";

  // ق-278: the shipment mirrors the order's four columns, row for row, so a reader moved onto
  // it reads the same courier, waybill, moments and therefore the same reconciliation.
  const [mirror] = await prisma.$queryRaw`
    SELECT
      count(*) FILTER (WHERE o.courier_name IS NOT NULL OR o.tracking_number IS NOT NULL
        OR o.handed_over_at IS NOT NULL OR o.cod_collected_at IS NOT NULL)::int AS parcels,
      count(s.id)::int AS shipments,
      count(s.id) FILTER (WHERE s.courier_name IS DISTINCT FROM o.courier_name
        OR s.tracking_number IS DISTINCT FROM o.tracking_number
        OR s.handed_over_at IS DISTINCT FROM o.handed_over_at
        OR s.cod_collected_at IS DISTINCT FROM o.cod_collected_at
        OR s.store_id IS DISTINCT FROM o.store_id)::int AS drifted,
      count(s.id) FILTER (WHERE s.status = 'cod_collected')::int AS collected
    FROM store_orders o
    LEFT JOIN shipments s ON s.order_id = o.id AND s.sequence = 1
    WHERE o.store_id = ${storeA.id}::uuid`;
  assert.ok(mirror.parcels > 0, "the scenario handed parcels over");
  assert.equal(mirror.shipments, mirror.parcels, "every parcel is shipment 1 of its order");
  assert.equal(mirror.drifted, 0, "the shipment and the order agree, field for field");
  assert.ok(mirror.collected > 0, "a collected parcel's shipment says so");
  summary.shipments = "shipment 1 mirrors courier, waybill, handover and cash (ق-278)";

  console.log(JSON.stringify({ suite: "delivery-cod", status: "passed", summary }, null, 2));
} finally {
  server.close();
  await prisma.$disconnect();
}
