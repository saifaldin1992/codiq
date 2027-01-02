/**
 * MD-5 «محفظتي» (ق-70, ق-408, ق-414) — what stands between a merchant and Codiq right now.
 *
 * This is a READ over records that already exist: the append-only ledger, the settlements, the
 * payments and his subscription. It writes nothing and adds no state that could disagree with
 * them.
 *
 * The cash of his orders never passes through Codiq, so what he usually sees here is what he owes:
 * the subscription, and the commission of the orders the market brought. What Codiq holds for him
 * — an order paid online, a market coupon — is taken from it, and the screen states each part.
 *
 * THE WINDOW IS «SINCE THE LAST SETTLEMENT»: it opens at the end of his most recent settlement
 * period and runs to now, and the screen says which date it starts from. What the settled periods
 * left unpaid is the opening balance (ق-409).
 */
import { prisma } from "../db/prisma.js";
import { billingSummary } from "./entitlement/billing.js";
import { nextMonthPrices } from "./entitlement/first-offer.js";
import { subscriptionTerms } from "./entitlement/terms.js";
import { merchantBalanceIqd, netPayout } from "./finance/account.js";
import { settlementNumbers } from "./finance/settlement-sums.js";
import { LEDGER_SUMS, signedLedgerTotals } from "./finance/signed-totals.js";

/** His subscription's line: what the next month costs, until when it is paid, what is due now. */
async function subscriptionLine(merchantId: string, now: Date) {
  const row = await prisma.merchantSubscription.findFirst({
    where: { merchantId, status: "active" },
    orderBy: { startedAt: "desc" },
    select: { id: true, paidThrough: true, plan: { select: { name: true } } },
  });
  if (!row) return null;
  const billing = billingSummary(row, now);
  const terms = await subscriptionTerms(prisma, row.id, now);
  const monthlyPriceIqd = (await nextMonthPrices(prisma, [terms], now)).get(row.id)!;
  return {
    planName: row.plan.name,
    monthlyPriceIqd,
    ...billing,
    dueIqd: billing.state === "current" ? 0 : monthlyPriceIqd,
  };
}

export async function merchantWallet(merchantId: string, now = new Date()) {
  const lastSettlement = await prisma.settlement.findFirst({
    where: { merchantId },
    orderBy: [{ periodTo: "desc" }, { createdAt: "desc" }],
    select: { id: true, periodTo: true, netPayoutIqd: true, createdAt: true },
  });
  // Strictly AFTER the settled period, so one order can never be counted twice.
  const from = lastSettlement?.periodTo ?? null;

  const [groups, settled, openingBalanceIqd, subscription] = await Promise.all([
    prisma.ledgerEntry.groupBy({
      by: ["entryType"],
      where: { merchantId, createdAt: { ...(from ? { gt: from } : {}), lte: now } },
      _count: { _all: true },
      _sum: LEDGER_SUMS,
    }),
    prisma.settlement.aggregate({
      where: { merchantId },
      _count: { _all: true },
      _sum: { netPayoutIqd: true },
    }),
    merchantBalanceIqd(prisma, merchantId),
    subscriptionLine(merchantId, now),
  ]);

  const totals = signedLedgerTotals(groups);
  const net = netPayout(totals);
  const balanceIqd = openingBalanceIqd + net;
  const accountIqd = balanceIqd - (subscription?.dueIqd ?? 0);
  return {
    /** The window the pending parts cover — always shown, never implied. */
    period: { from, to: now },
    /** Null when he has never been settled: the window then runs from the start. */
    lastSettlement: lastSettlement
      ? {
          ...settlementNumbers(lastSettlement),
          netPayoutIqd: Number(lastSettlement.netPayoutIqd ?? 0),
        }
      : null,
    pending: {
      ...totals,
      // What the shopper paid online and Codiq holds: the net without its other two parts.
      heldIqd: net + totals.commissionIqd - totals.platformDiscountIqd,
      netPayoutIqd: net,
    },
    lifetime: {
      settledCount: settled._count._all,
      settledNetIqd: Number(settled._sum.netPayoutIqd ?? 0),
    },
    subscription,
    /** ق-409: what the settled periods left between the two, after every payment since. */
    openingBalanceIqd,
    /** His orders' account now. Above zero Codiq owes him; below zero he owes Codiq. */
    balanceIqd,
    /** ق-414: the one number, the subscription due in it. One of the two is always zero. */
    dueToCodiqIqd: Math.max(0, -accountIqd),
    dueToMerchantIqd: Math.max(0, accountIqd),
  };
}

type Wallet = Awaited<ReturnType<typeof merchantWallet>>;

/** ق-414: the number alone and what it is made of — his home, and the desk that takes his money. */
export const accountNow = (wallet: Wallet) => ({
  dueToCodiqIqd: wallet.dueToCodiqIqd,
  dueToMerchantIqd: wallet.dueToMerchantIqd,
  subscriptionDueIqd: wallet.subscription?.dueIqd ?? 0,
  balanceIqd: wallet.balanceIqd,
});
