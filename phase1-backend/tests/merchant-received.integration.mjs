/**
 * ق-408 — the cash of a delivered order goes from the courier to the merchant; Codiq holds only
 * what was paid online. With ج-1's decision (3): what the merchant was paid beforehand is his too.
 *
 *   - the courier collects only what is still owed (`total − received`);
 *   - a delivered cash order adds nothing to the merchant's balance at Codiq: what is left of it
 *     is the commission, and the order says it is paid;
 *   - the wallet, the settlement (its preview and its row) and the cash screen say one number;
 *   - what a card, a lender or the partner app paid is Codiq's to hand over; an instalment plan
 *     leaves the delivery fee to the door;
 *   - the commission base does not move, and a return reverses the whole entry;
 *   - a ledger entry names its merchant, and no other merchant than its store's.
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

  // ---------- completion books all of it as his ----------
  const complete = await request(`/merchant/stores/${store.slug}/orders/${partial.id}/status`, {
    method: "POST",
    token: store.token,
    body: { toStatus: "completed", expectedVersion: partial.version },
  });
  assert.equal(complete.status, 200, JSON.stringify(complete.payload));
  const entry = await prisma.ledgerEntry.findFirstOrThrow({
    where: { orderId: partial.id, entryType: "order_completed" },
  });
  assert.equal(entry.receivedByMerchantIqd, 23000, "10,000 beforehand and 13,000 at the door");
  assert.equal(entry.subtotalIqd, 20000, "the commission base does not move");
  assert.equal(entry.merchantId, merchantId, "the entry names its merchant");
  const paidAtDoor = await prisma.storeOrder.findUniqueOrThrow({ where: { id: partial.id } });
  assert.equal(paidAtDoor.paymentStatus, "paid", "a delivered order is a paid order");
  assert.equal(paidAtDoor.receivedIqd, 10000, "…and what he took beforehand stays as written");

  // ---------- an order of the market, cash at the door: one number on three screens ----------
  const deliver = (order) =>
    request(`/merchant/stores/${store.slug}/orders/${order.id}/status`, {
      method: "POST",
      token: store.token,
      body: { toStatus: "completed", expectedVersion: order.version },
    });
  const fromMarket = { ...shopping, viaMarket: true, courierName: "شركة التوصيل" };
  const cash = await makeOrder({ ...fromMarket, paymentMethodCode: "cod" });
  const before = await merchantWallet(merchantId);
  assert.equal((await deliver(cash)).status, 200);
  const afterCash = await merchantWallet(merchantId);
  const commission = 600; // 3% of 20,000, the market's rate (ق-300)
  assert.equal(
    afterCash.balanceIqd - before.balanceIqd,
    -commission,
    "a delivered cash order adds nothing to his balance: what is left of it is the commission"
  );
  assert.equal(afterCash.dueToCodiqIqd, before.dueToCodiqIqd + commission);
  assert.equal(afterCash.dueToMerchantIqd, 0);
  const cashScreen = await request(
    `/merchant/stores/${store.slug}/orders/cod-reconciliation?courier=${encodeURIComponent("شركة التوصيل")}`,
    { token: store.token }
  );
  assert.equal(cashScreen.status, 200, JSON.stringify(cashScreen.payload));
  const atDoor = afterCash.pending.receivedByMerchantIqd - before.pending.receivedByMerchantIqd;
  assert.equal(cashScreen.payload.totals.collectedIqd, 23000);
  assert.equal(atDoor, 23000, "the wallet and the cash screen say one number for one order");

  // ---------- what Codiq holds is his ----------
  const paidOnline = async (paymentMethodCode, paymentStatus) => {
    const order = await makeOrder({ ...fromMarket, paymentMethodCode, paymentStatus });
    const start = (await merchantWallet(merchantId)).balanceIqd;
    assert.equal((await deliver(order)).status, 200, paymentMethodCode);
    const now = await prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id } });
    assert.equal(now.paymentStatus, paymentStatus, "what was paid online keeps its word");
    return (await merchantWallet(merchantId)).balanceIqd - start;
  };
  assert.equal(await paidOnline("market_card", "paid"), 23000 - commission);
  assert.equal(await paidOnline("market_partner", "paid"), 23000 - commission);
  assert.equal(
    await paidOnline("market_instalments", "instalments"),
    20000 - commission,
    "the lender paid the goods; the delivery fee was cash at the door"
  );
  const wallet = await merchantWallet(merchantId);
  assert.equal(wallet.pending.heldIqd, 23000 + 23000 + 20000, "stated as its own line");
  assert.equal(wallet.pending.netPayoutIqd, wallet.pending.heldIqd - 4 * commission);

  // ---------- the settlement is the wallet ----------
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
  assert.equal(preview.receivedByMerchantIqd, wallet.pending.receivedByMerchantIqd);
  assert.equal(preview.netPayoutIqd, wallet.pending.netPayoutIqd, "the preview is the wallet");
  const settlement = await createSettlement(
    { kind: "platform_owner", id: owner.id },
    { ...period, periodTo: preview.periodTo, expectedNetPayoutIqd: preview.netPayoutIqd }
  );
  const row = await prisma.settlement.findUniqueOrThrow({ where: { id: settlement.id } });
  assert.equal(Number(row.receivedByMerchantIqd), preview.receivedByMerchantIqd);
  assert.equal(
    Number(row.netPayoutIqd),
    preview.netPayoutIqd,
    "the stored net is the same formula"
  );

  // ---------- the entry's merchant is its store's ----------
  const stranger = await prisma.merchant.create({
    data: { email: `${testId}.other@codiq.test`, passwordHash: "x", businessName: "غيره" },
  });
  const plain = await makeOrder({ status: "completed" });
  const line = {
    storeId: store.id,
    orderId: plain.id,
    entryType: "order_completed",
    subtotalIqd: 5000,
    deliveryFeeIqd: 0,
    commissionIqd: 0,
    commissionBps: 0,
    planCode: "free",
  };
  await assert.rejects(
    prisma.ledgerEntry.create({ data: { ...line, merchantId: stranger.id } }),
    /CODIQ_LEDGER_ENTRY_MERCHANT/,
    "an entry cannot name another merchant"
  );
  const unnamed = await prisma.ledgerEntry.create({ data: line });
  assert.equal(unnamed.merchantId, merchantId, "a writer that leaves him out gets the store's");
  const closed = await merchantWallet(merchantId);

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
  assert.equal(reversal.receivedByMerchantIqd, 23000);
  const after = await merchantWallet(merchantId);
  assert.equal(
    after.pending.receivedByMerchantIqd,
    closed.pending.receivedByMerchantIqd - 23000,
    "the reversal subtracts it again"
  );
  assert.equal(after.balanceIqd, closed.balanceIqd + entry.commissionIqd, "…and the commission");
  console.log(JSON.stringify({ suite: "merchant-received", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
