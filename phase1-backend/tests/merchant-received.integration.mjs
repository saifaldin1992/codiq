/**
 * Ideas study ج-1, decision (3) of 2026-12-14 — an order the merchant was already paid for, in
 * full or in part, records the AMOUNT he received and HOW. That money never passed through the
 * platform, so:
 *
 *   - the courier collects only what is still owed (`total − received`);
 *   - the completion's ledger entry carries it, and the payout subtracts it — the wallet, the
 *     settlement preview, and the settlement row's generated net all agree;
 *   - the commission base does not move: the merchant still made the sale;
 *   - a return reverses it with the rest of the entry.
 *
 * Run: pnpm merchant-received:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore, storeOrderMaker } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `mrcv-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "merchant-received-test-secret-only-not-for-production"
);
const { merchantWallet } = await import("../src/services/merchant-wallet.service.ts");
const { cashToCollectIqd } = await import("../src/services/delivery/fields.ts");
const { previewSettlement, createSettlement } =
  await import("../src/services/finance/settlements.ts");

try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96479${String(Date.now()).slice(-8)}`,
    password: "MerchantReceived!2026",
  });
  const { merchantId } = await prisma.store.findUniqueOrThrow({
    where: { id: store.id },
    select: { merchantId: true },
  });
  const makeOrder = storeOrderMaker(prisma, store.id, `${testId}-o`);
  const shopping = {
    status: "out_for_delivery",
    subtotalIqd: 20000,
    deliveryFeeIqd: 3000,
    totalIqd: 23000,
    handedOverAt: new Date(),
  };

  // ---------- the courier's figure ----------
  const partial = await makeOrder({
    ...shopping,
    receivedIqd: 10000,
    receivedMethod: "zaincash",
    paymentStatus: "partially_paid",
  });
  assert.equal(cashToCollectIqd(partial), 13000, "the courier collects what is still owed");
  const whole = { ...shopping, receivedIqd: 23000, receivedMethod: "cash", paymentStatus: "paid" };
  assert.equal(cashToCollectIqd(whole), 0, "paid in full: nothing at the door");
  const bad = await makeOrder({ ...shopping, receivedIqd: 5000 }).then(
    () => null,
    (error) => error
  );
  assert.ok(bad, "an amount without its method is refused by the database");

  // ---------- completion books it, the payout subtracts it ----------
  const complete = await request(`/merchant/stores/${store.slug}/orders/${partial.id}/status`, {
    method: "POST",
    token: store.token,
    body: { toStatus: "completed", expectedVersion: partial.version },
  });
  assert.equal(complete.status, 200, JSON.stringify(complete.payload));
  const entry = await prisma.ledgerEntry.findFirstOrThrow({
    where: { orderId: partial.id, entryType: "order_completed" },
  });
  assert.equal(entry.receivedByMerchantIqd, 10000);
  assert.equal(entry.subtotalIqd, 20000, "the commission base does not move");
  const wallet = await merchantWallet(merchantId);
  assert.equal(wallet.pending.receivedByMerchantIqd, 10000);
  assert.equal(wallet.pending.netPayoutIqd, 20000 + 3000 - 10000 - entry.commissionIqd);

  const ownerEmail = `${testId}.owner@codiq.test`;
  const owner = await prisma.platformOwner.create({
    data: { email: ownerEmail, passwordHash: "x", displayName: "مالك" },
  });
  const period = {
    merchantId,
    periodFrom: new Date(entry.createdAt.valueOf() - 60_000).toISOString(),
    periodTo: new Date(Date.now() + 1000).toISOString(),
  };
  const preview = await previewSettlement(period);
  assert.equal(preview.receivedByMerchantIqd, 10000);
  assert.equal(preview.netPayoutIqd, wallet.pending.netPayoutIqd, "the preview is the wallet");
  const settlement = await createSettlement(
    { kind: "platform_owner", id: owner.id },
    { ...period, periodTo: preview.periodTo, expectedNetPayoutIqd: preview.netPayoutIqd }
  );
  const row = await prisma.settlement.findUniqueOrThrow({ where: { id: settlement.id } });
  assert.equal(Number(row.receivedByMerchantIqd), 10000);
  assert.equal(
    Number(row.netPayoutIqd),
    preview.netPayoutIqd,
    "the stored net is the same formula"
  );

  // ---------- a return reverses it with the rest ----------
  const back = await request(`/merchant/stores/${store.slug}/orders/${partial.id}/status`, {
    method: "POST",
    token: store.token,
    body: { toStatus: "returned", expectedVersion: partial.version + 1, returnReason: "other" },
  });
  assert.equal(back.status, 200, JSON.stringify(back.payload));
  const reversal = await prisma.ledgerEntry.findFirstOrThrow({
    where: { orderId: partial.id, entryType: "order_returned" },
  });
  assert.equal(reversal.receivedByMerchantIqd, 10000);
  const after = await merchantWallet(merchantId);
  assert.equal(after.pending.receivedByMerchantIqd, -10000, "the reversal subtracts it again");
  console.log(JSON.stringify({ suite: "merchant-received", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
