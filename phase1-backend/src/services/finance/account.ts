/**
 * ق-408, ق-409 — the account between Codiq and a merchant.
 *
 * The cash of a delivered order goes from the courier to the merchant, so an order usually leaves
 * one thing between him and Codiq: the market's commission. What Codiq does hold for him — what a
 * market card, a lender or the partner app paid, and the market coupons it gave — is his.
 *
 * A period's net is what its orders come to. A settlement closes the period, and its net stays on
 * the account until a payment covers it. Above zero Codiq owes the merchant; below zero he owes
 * Codiq.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";

export type FinanceClient = Prisma.TransactionClient | typeof prisma;

/**
 * The net of a period, written ONCE for TypeScript; `settlements.net_payout_iqd` is the same
 * formula generated in the database.
 *
 * 19-د — THE LOYALTY TERM IS NOT COSMETIC: the ledger books `subtotal − coupon` as the
 * commissionable net, and the points were never collected. It is a SUBTRACTION and not a smaller
 * `subtotalIqd` on purpose — shrinking the subtotal would move the commission base, and the owner
 * decided on 2026-09-04 that it does not move. What reached the merchant directly (ج-1 (3),
 * ق-408) is the same kind of term.
 */
export function netPayout(parts: {
  subtotalIqd: number;
  deliveryFeeIqd: number;
  loyaltyDiscountIqd: number | null;
  receivedByMerchantIqd: number;
  commissionIqd: number;
}): number {
  const deductions =
    (parts.loyaltyDiscountIqd ?? 0) + parts.receivedByMerchantIqd + parts.commissionIqd;
  return parts.subtotalIqd + parts.deliveryFeeIqd - deductions;
}

/** What the closed periods and the payments since leave between the two — in the database. */
export async function merchantBalanceIqd(
  client: FinanceClient,
  merchantId: string
): Promise<number> {
  const rows = await client.$queryRaw<Array<{ balance: bigint }>>`
    SELECT codiq_merchant_balance(${merchantId}::uuid) AS balance`;
  return Number(rows[0]!.balance);
}

/** The same, for every merchant whose account is not even: the owner's report lists them all. */
export async function openMerchantBalances(client: FinanceClient): Promise<Map<string, number>> {
  const rows = await client.$queryRaw<Array<{ merchant_id: string; balance: bigint }>>`
    SELECT merchant_id::text, sum(amount)::bigint AS balance FROM (
      SELECT merchant_id, net_payout_iqd AS amount FROM settlements
      UNION ALL
      SELECT merchant_id, CASE direction WHEN 'from_merchant' THEN amount_iqd ELSE -amount_iqd END
        FROM merchant_payments
    ) account GROUP BY merchant_id HAVING sum(amount) <> 0`;
  return new Map(rows.map((row) => [row.merchant_id, Number(row.balance)]));
}
