import { t } from "@/i18n";
import { dayFormat, numberFormat } from "@/lib/locale";

const chip = "rounded-full bg-codiq-neutral-soft px-2.5 py-1 text-codiq-text-muted";

/**
 * Ideas study ع-10: when the customer first bought and what a purchase of his averages. Cancelled
 * and rejected orders are no purchase (the server's rule); a customer without one shows neither.
 */
export function PurchaseChips({
  firstOrderAt,
  averageOrderIqd,
}: {
  firstOrderAt?: string | null;
  averageOrderIqd?: number | null;
}) {
  if (!firstOrderAt) return null;
  return (
    <>
      <span data-testid="customer-first-order" className={chip}>
        {t("customers.firstOrder", { date: dayFormat.format(new Date(firstOrderAt)) })}
      </span>
      {averageOrderIqd != null ? (
        <span data-testid="customer-average-order" className={chip}>
          {t("customers.averageOrder", { amount: numberFormat.format(averageOrderIqd) })}
        </span>
      ) : null}
    </>
  );
}
