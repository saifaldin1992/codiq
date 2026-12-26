/** The market checkout's sums: what the store's own checkout will charge. */
import { DeliveryWindow } from "@/components/storefront/delivery-window";
import { FreeDeliveryLine } from "@/components/storefront/free-delivery-line";
import { BelowMinimum } from "@/components/storefront/order-terms";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";
import type { Summary } from "../use-checkout-summary";
import { SummaryRow as Row } from "./SummaryRow";

type Props = { summary: Summary; fee: number; pickup: boolean; payment: string };

const minus = (amount: number) => `− ${iqd(amount)}`;

function Payment({ payment, fee }: { payment: string; fee: number }) {
  const said =
    payment === "cod"
      ? t("marketCheckout.cash")
      : payment === "market_card"
        ? t("marketCheckout.card")
        : payment === "market_instalments"
          ? t("marketCheckout.instalments", { fee: iqd(fee) })
          : null;
  return said ? <p className="text-[11px] text-codiq-text-muted">{said}</p> : null;
}

export function CheckoutTotals({ summary, fee, pickup, payment }: Props) {
  const { delivery, bundleSavingIqd, discountIqd, platformDiscountIqd, subtotalIqd } = summary;
  const coupon = discountIqd - bundleSavingIqd;
  const free = fee === 0 ? t("marketCheckout.free") : iqd(fee);
  return (
    <Card
      as="section"
      look="md"
      className="space-y-1.5 text-sm"
      data-testid="market-checkout-totals"
    >
      <Row label={t("marketCheckout.subtotal")} value={iqd(subtotalIqd)} />
      {bundleSavingIqd ? (
        <Row label={t("marketCheckout.bundles")} value={minus(bundleSavingIqd)} />
      ) : null}
      {coupon ? <Row label={t("marketCheckout.coupon")} value={minus(coupon)} /> : null}
      {platformDiscountIqd ? (
        <Row label={t("marketCheckout.marketCoupon")} value={minus(platformDiscountIqd)} />
      ) : null}
      <Row
        label={t(pickup ? "marketCheckout.pickup" : "marketCheckout.fee")}
        value={delivery.available ? free : "—"}
      />
      {pickup ? null : <DeliveryWindow days={delivery.days} />}
      {!delivery.available && delivery.reason ? (
        <p className="text-xs text-codiq-danger" data-testid="market-checkout-delivery-problem">
          {delivery.reason}
        </p>
      ) : null}
      <div className="py-1 text-codiq-accent empty:hidden">
        <FreeDeliveryLine left={delivery.leftToFreeIqd} goodsIqd={subtotalIqd - discountIqd} />
      </div>
      <div className="flex justify-between border-t border-codiq-border pt-2 text-base font-black text-codiq-text">
        <span>{t("marketCheckout.total")}</span>
        <span data-testid="market-checkout-total">{iqd(summary.totalIqd)}</span>
      </div>
      <Payment payment={payment} fee={fee} />
      <BelowMinimum
        left={summary.leftToMinimumIqd}
        minimumIqd={summary.store.minOrderIqd}
        className="text-codiq-accent"
      />
    </Card>
  );
}
