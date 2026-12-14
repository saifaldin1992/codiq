/**
 * The order's money rows that appear only when they exist: a market coupon the platform pays
 * (M8b), and — ideas study ج-1 — what the merchant was already paid and what the courier still
 * collects. Kept out of detail.tsx so its arithmetic block reads the same for every order.
 */
import { t } from "@/i18n";
import { formatAmount, type Order, type OrderLine } from "./shared";

/** ج-1 (3): paid to the merchant directly, and how; the courier collects the rest. */
export type OrderReceived = { receivedIqd?: number; receivedMethod?: string | null };
/** ج-1 (4): the part of the order's discount this line carries. */
export type LineDiscount = { discountIqd?: number };

const ROW = "flex justify-between text-codiq-text-muted";

function methodLabel(method: string | null | undefined) {
  const key = `manualOrder.method.${method ?? "cash"}` as Parameters<typeof t>[0];
  return t(key) ?? method ?? "";
}

/**
 * Marketplace M8b: a market coupon the platform pays — above the total it is part of. The amount
 * comes formatted from detail.tsx, where the order-money guard reads that it is drawn.
 */
export function PlatformCouponRow({ amount }: { amount: string | null }) {
  if (!amount) return null;
  return (
    <div className={ROW} data-testid="order-platform-discount">
      <span>{t("orders.money.platformCoupon")}</span>
      <span>{amount}</span>
    </div>
  );
}

/** ج-1 (3): under the total — what he was already paid, and what the courier still collects. */
export function ReceivedRows({ order }: { order: Order }) {
  const received = order.receivedIqd ?? 0;
  if (!received) return null;
  return (
    <>
      <div className={ROW} data-testid="order-received">
        <span>{t("orders.money.received", { method: methodLabel(order.receivedMethod) })}</span>
        <span>{formatAmount(received)}</span>
      </div>
      <div className={`${ROW} font-bold`} data-testid="order-remaining">
        <span>{t("orders.money.remaining")}</span>
        <span>{formatAmount(Math.max(0, order.totalIqd - received))}</span>
      </div>
    </>
  );
}

/** A line's total, with its own discount under it when it has one (ج-1, decision 4). */
export function LineAmount({ item }: { item: OrderLine }) {
  return (
    <>
      {formatAmount(item.lineTotalIqd)}
      {item.discountIqd ? (
        <span className="block text-[11px] font-semibold text-codiq-success">
          {t("orders.money.lineDiscount", { amount: formatAmount(item.discountIqd) })}
        </span>
      ) : null}
    </>
  );
}
