import { t } from "@/i18n";
import { dayFormat, numberFormat } from "@/lib/locale";
import { Badge } from "@/components/ui/badge";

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
      <Badge data-testid="customer-first-order" tone="neutral">
        {t("customers.firstOrder", { date: dayFormat.format(new Date(firstOrderAt)) })}
      </Badge>
      {averageOrderIqd != null ? (
        <Badge data-testid="customer-average-order" tone="neutral">
          {t("customers.averageOrder", { amount: numberFormat.format(averageOrderIqd) })}
        </Badge>
      ) : null}
    </>
  );
}
