/**
 * Finance — reports. Split verbatim from finance.service.ts (review batch 2, ت-١٠);
 * finance.service.ts re-exports what it always exported.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import {
  parseListLimit,
  readListCursor,
  keysetWhere,
  pageOf,
  encodeListCursor,
} from "../list-page.js";
import { openMerchantBalances } from "./account.js";
import { settlementNumbers } from "./settlement-sums.js";
import { LEDGER_SUMS, signedLedgerTotals } from "./signed-totals.js";

export function parseReportRange(query: Record<string, unknown>) {
  const parse = (value: unknown, fallback: Date) => {
    if (value === undefined || value === "") return fallback;
    const parsed = new Date(String(value));
    if (Number.isNaN(parsed.valueOf()))
      throw new HttpError(400, "INVALID_DATE_FILTER", "التاريخان بصيغة صحيحة (ISO).");
    return parsed;
  };
  const now = new Date();
  const from = parse(query.from, new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
  const to = parse(query.to, now);
  if (to <= from)
    throw new HttpError(400, "INVALID_DATE_FILTER", "تاريخ النهاية بعد تاريخ البداية.");
  return { from, to };
}

/**
 * 19-د — the delivery fee as a share of the goods it delivered, in basis points.
 *
 * `commissionFor` is fed the subtotal only and the delivery fee is remitted
 * whole (ADR-006), which is a deliberate split. Its abuse is not: a merchant
 * pricing goods at 1,000 and delivery at 99,000 books almost no commission and
 * is still paid everything, and this report showed delivery and commission side
 * by side without ever relating them. `MAX_DELIVERY_RATE_IQD` bounds the
 * absurd version; a 30/70 shift is legal and this number is how it becomes
 * legible to whoever settles him.
 *
 * Basis points rather than a float — a ratio is not money, but a rounded
 * integer is what the rest of this file speaks and what a screen can print. A
 * period with no sales has no ratio, and reports null rather than a number
 * invented from a division by zero.
 */
function deliveryShareBps(totals: { subtotalIqd: number; deliveryFeeIqd: number }): number | null {
  if (totals.subtotalIqd <= 0) return null;
  return Math.round((totals.deliveryFeeIqd * 10000) / totals.subtotalIqd);
}

/** The cursor's list kind for the report's entries page. */
const FINANCE_ENTRIES_KIND = "finance.report.entries";

export async function merchantFinanceReport(merchantId: string, query: Record<string, unknown>) {
  const { from, to } = parseReportRange(query);
  const where = { merchantId, createdAt: { gte: from, lte: to } };
  // The totals are exact over the whole period; the entries are a PAGE of it. They used to stop
  // at the newest 200 with no way on, so a busy month showed its last days only.
  const limit = parseListLimit(query.limit, 200, 200);
  const cursor = await readListCursor(FINANCE_ENTRIES_KIND, query.cursor);
  const [rows, groups] = await Promise.all([
    prisma.ledgerEntry.findMany({
      where: { ...where, ...keysetWhere("createdAt", "desc", cursor) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      select: {
        id: true,
        storeId: true,
        orderId: true,
        entryType: true,
        subtotalIqd: true,
        deliveryFeeIqd: true,
        loyaltyDiscountIqd: true,
        receivedByMerchantIqd: true,
        commissionIqd: true,
        commissionBps: true,
        planCode: true,
        note: true,
        createdAt: true,
        store: { select: { slug: true, name: true } },
        order: { select: { orderNumber: true } },
      },
    }),
    prisma.ledgerEntry.groupBy({
      by: ["entryType"],
      where,
      _count: { _all: true },
      _sum: LEDGER_SUMS,
    }),
  ]);
  const { page: entries, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(FINANCE_ENTRIES_KIND, last.createdAt, last.id)
  );
  return { period: { from, to }, totals: signedLedgerTotals(groups), entries, nextCursor };
}

/** The cursor's list kind. One per list, so a cursor cannot cross lists. */
const SETTLEMENTS_KIND = "finance.settlements";

/**
 * D-18: capped at 100 with no page 2. A settlement is written every payout
 * cycle and nothing ever removes one, so a merchant in his third year could no
 * longer reach his first year's payouts — on the screen that exists to prove
 * what he was paid.
 */
export async function merchantSettlements(
  merchantId: string,
  rawLimit?: unknown,
  rawCursor?: unknown
) {
  const limit = parseListLimit(rawLimit);
  const cursor = await readListCursor(SETTLEMENTS_KIND, rawCursor);
  const rows = await prisma.settlement.findMany({
    where: { merchantId, ...keysetWhere("createdAt", "desc", cursor) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(SETTLEMENTS_KIND, last.createdAt, last.id)
  );
  return { settlements: page.map(settlementNumbers), nextCursor };
}

/**
 * The merchants with orders in the period, and — whatever the period — those whose account is not
 * even (ق-409): a debt is not hidden because its merchant sold nothing this month.
 */
export async function platformFinanceReport(query: Record<string, unknown>) {
  const { from, to } = parseReportRange(query);
  const [groups, balances] = await Promise.all([
    prisma.ledgerEntry.groupBy({
      by: ["merchantId", "entryType"],
      where: { createdAt: { gte: from, lte: to } },
      _count: { _all: true },
      _sum: LEDGER_SUMS,
    }),
    openMerchantBalances(prisma),
  ]);
  const byMerchant = new Map<string, typeof groups>();
  for (const group of groups)
    byMerchant.set(group.merchantId, [...(byMerchant.get(group.merchantId) ?? []), group]);
  const merchants = await prisma.merchant.findMany({
    where: { id: { in: [...Array.from(byMerchant.keys()), ...Array.from(balances.keys())] } },
    select: { id: true, email: true, businessName: true },
  });
  return {
    period: { from, to },
    totals: signedLedgerTotals(groups),
    merchants: merchants
      .map(({ id, ...merchant }) => {
        const totals = signedLedgerTotals(byMerchant.get(id) ?? []);
        return {
          merchantId: id,
          ...merchant,
          totals,
          deliveryToSubtotalBps: deliveryShareBps(totals),
          /** The settled account: above zero Codiq owes him, below zero he owes Codiq. */
          openingBalanceIqd: balances.get(id) ?? 0,
        };
      })
      .sort((a, b) => b.totals.commissionIqd - a.totals.commissionIqd),
  };
}
