/**
 * ق-477 — a store hears of its first order with no setting touched, and of its stock every time.
 *
 *   1. A merchant signs up and touches nothing: the first guest order reaches his own address.
 *      What markets to customers, and the daily summary, stay off until he asks.
 *   2. Low stock: told on coming down to the threshold and again on running out, not in between;
 *      after a refill the same number is news again. A product without a threshold says nothing.
 *   3. Two movements at the same moment tell him once, with the number that is really left.
 *   4. The master switch still silences all of it.
 *
 * Run: pnpm heard-first-day:test
 */
import assert from "node:assert/strict";
import { firstDayStores } from "./helpers/first-day-store.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `heard-${Date.now().toString(36)}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "heard-first-day-test-secret-only-not-for-production"
);
const { processOutboxBatch } = await import("../src/notifications/outbox-worker.ts");
const { enqueueLowStockIfCrossed } =
  await import("../src/notifications/notification-outbox.service.ts");
const { abandonedCartSettingsView } = await import("../src/services/abandoned-cart.service.ts");
const { FakeNotificationProvider } = await import("./helpers/fake-notification-provider.ts");
const { signUp, addProduct, guestOrder } = firstDayStores({ prisma, base, request, testId });

/** What reaches one address when the worker runs. */
async function delivered(email) {
  const provider = new FakeNotificationProvider();
  await processOutboxBatch(provider, { now: new Date(Date.now() + 1000) });
  return provider.sent.filter((mail) => mail.to === email).map((mail) => mail.subject);
}

try {
  await prisma.notificationOutbox.deleteMany();
  const a = await signUp("a", 1);

  // ── 1. the first order ───────────────────────────────────────────────────
  const lamp = await addProduct(a, { stockQuantity: 5, lowStockThreshold: 3 });
  const placed = await guestOrder(a, lamp.id, "Baghdad", 1);
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  const first = await delivered(a.email);
  assert.equal(first.length, 1, JSON.stringify(first));
  assert.ok(first[0].includes(placed.payload.order.orderNumber), first[0]);
  assert.equal((await abandonedCartSettingsView(a.id)).enabled, false);
  const settings = await prisma.notificationSettings.findUniqueOrThrow({
    where: { storeId: a.id },
  });
  assert.equal(settings.dailyDigestEnabled, false);

  // ── 2. the stock, every time ─────────────────────────────────────────────
  const setStock = async (product, stockQuantity) => {
    const answer = await request(
      `/merchant/stores/${a.slug}/catalog/products/${product.id}/inventory`,
      { method: "POST", token: a.token, body: { stockQuantity, reason: "count" } }
    );
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return delivered(a.email);
  };
  // ق-533: his number stops at what an open order holds, and this order is not the subject here.
  await prisma.inventoryReservation.updateMany({
    where: { storeId: a.id },
    data: { status: "released", releasedAt: new Date(), releaseReason: "cancelled" },
  });
  const low = ["تنبيه مخزون منخفض — مصباح"];
  const out = ["نفد من المخزون — مصباح"];
  assert.deepEqual(await setStock(lamp, 4), []);
  assert.deepEqual(await setStock(lamp, 3), low, "down to the threshold");
  assert.deepEqual(await setStock(lamp, 1), [], "still low: he knows");
  assert.deepEqual(await setStock(lamp, 0), out, "none left");
  assert.deepEqual(await setStock(lamp, 9), [], "a refill is his own doing");
  assert.deepEqual(await setStock(lamp, 3), low, "the same number, after a refill");
  assert.deepEqual(await setStock(lamp, 0), out);
  await setStock(lamp, 9);
  assert.deepEqual(await setStock(lamp, 0), out, "all at once: one mail, the one that matters");
  const quiet = await addProduct(a, { stockQuantity: 5 });
  assert.deepEqual(await setStock(quiet, 0), [], "no threshold, no alert");

  // ── 3. two at the same moment ────────────────────────────────────────────
  await setStock(lamp, 5);
  const variant = await prisma.productVariant.findFirstOrThrow({ where: { productId: lamp.id } });
  const sale = () =>
    prisma.$transaction(async (tx) => {
      await tx.productVariant.findFirst({ where: { id: variant.id } }); // both read five first
      await new Promise((resolve) => setTimeout(resolve, 150));
      await tx.productVariant.updateMany({
        where: { id: variant.id, stockQuantity: { gte: 1 } },
        data: { stockQuantity: { decrement: 1 } },
      });
      await enqueueLowStockIfCrossed(tx, { storeId: a.id, variantId: variant.id, taken: 1 });
    });
  await Promise.all([sale(), sale()]);
  const told = await prisma.notificationOutbox.findMany({
    where: { storeId: a.id, eventType: "low_stock", status: "pending" },
  });
  assert.deepEqual(
    told.map((row) => row.payload.stockQuantity),
    [3]
  );
  assert.deepEqual(await delivered(a.email), low);

  // ── 4. the switch, and the mail it does not reach (ق-566) ────────────────────────────────────────────────────────
  const off = await request(`/merchant/stores/${a.slug}/notifications/settings`, {
    method: "PUT",
    token: a.token,
    body: { isEnabled: false },
  });
  assert.equal(off.status, 200, JSON.stringify(off.payload));
  await setStock(lamp, 9);
  assert.deepEqual(await setStock(lamp, 0), []);
  await setStock(lamp, 9);
  const { orderNumber } = (await guestOrder(a, lamp.id, "Baghdad", 2)).payload.order;
  assert.deepEqual(await delivered(a.email), [`طلب جديد ${orderNumber}`]);

  console.log(JSON.stringify({ suite: "heard-first-day", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
