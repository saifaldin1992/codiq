/** What was ordered and what it comes to — ق-471: every line with its colour and size. */
import { t } from "@/i18n";
import { Card } from "@/components/ui/card";
import { lineName } from "@/lib/line-name";
import { numberFormat } from "@/lib/locale";
import { LinePicture } from "./line-picture";
import { LineAmount, PlatformCouponRow, ReceivedRows } from "./money-extras";
import { formatAmount, type Order, type OrderLine } from "./shared";

/** `storeSlug` is the merchant's own page; the platform's view of an order draws no pictures. */
export function ItemsCard({ order, storeSlug }: { order: Order; storeSlug?: string }) {
  return (
    <Card as="section" look="lg soft" data-testid="order-items">
      <h3 className="text-base font-bold text-codiq-text">{t("orderPage.items")}</h3>
      <div className="mt-4 divide-y divide-codiq-border">
        {order.items?.map((item) => (
          <Line key={item.id} item={item} storeSlug={storeSlug} />
        ))}
        {!order.items?.length ? (
          <p className="py-3 text-sm text-codiq-text-muted">{t("orderPage.items.none")}</p>
        ) : null}
      </div>
      <Sums order={order} />
    </Card>
  );
}

function Line({ item, storeSlug }: { item: OrderLine; storeSlug?: string }) {
  const count = { quantity: numberFormat.format(item.quantity) };
  return (
    <div className="flex items-start gap-3 py-3">
      {storeSlug ? <LinePicture storeSlug={storeSlug} item={item} /> : null}
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-codiq-text" data-testid="order-line-name">
          {lineName(item.productName, item.variantName)}
        </p>
        <p className="mt-1 text-xs text-codiq-text-muted">
          {t("orderPage.items.count", { ...count, price: formatAmount(item.unitPriceIqd) })}
        </p>
        {item.sku ? (
          <p className="text-xs text-codiq-text-muted">
            {t("orderPage.items.sku", { sku: item.sku })}
          </p>
        ) : null}
        {item.addons?.length ? (
          <p
            className="mt-1 text-xs font-semibold text-codiq-accent"
            data-testid="order-line-addons"
          >
            +{" "}
            {item.addons
              .map((addon) => `${addon.name} (${formatAmount(addon.priceIqd)})`)
              .join(t("orderPage.comma"))}
          </p>
        ) : null}
      </div>
      <p className="shrink-0 font-bold text-codiq-text-secondary">
        <LineAmount item={item} />
      </p>
    </div>
  );
}

function Sum({ label, amount }: { label: string; amount: string }) {
  return (
    <div className="flex justify-between text-codiq-text-muted">
      <span>{label}</span>
      <span>{amount}</span>
    </div>
  );
}

/** Every term of the total (the order-money guard reads that each one is drawn here). */
function Sums({ order }: { order: Order }) {
  const code = order.couponCode;
  const points = order.loyaltyPointsSpent;
  return (
    <div className="mt-4 space-y-2 border-t border-codiq-border pt-4 text-sm">
      <Sum label={t("orderPage.sum.goods")} amount={formatAmount(order.subtotalIqd)} />
      <Sum
        label={t(order.fulfilment === "pickup" ? "orderPage.sum.pickup" : "orderPage.sum.delivery")}
        amount={formatAmount(order.deliveryFeeIqd)}
      />
      {order.discountIqd > 0 ? (
        <Sum
          label={code ? t("orderPage.sum.coupon", { code }) : t("orderPage.sum.discount")}
          amount={formatAmount(order.discountIqd)}
        />
      ) : null}
      {order.loyaltyDiscountIqd > 0 ? (
        <Sum
          label={
            points
              ? t("orderPage.sum.pointsSpent", { points: numberFormat.format(points) })
              : t("orderPage.sum.points")
          }
          amount={formatAmount(order.loyaltyDiscountIqd)}
        />
      ) : null}
      <PlatformCouponRow
        amount={order.platformDiscountIqd ? formatAmount(order.platformDiscountIqd) : null}
      />
      <div className="flex justify-between pt-1 font-bold text-codiq-text">
        <span>{t("orderPage.sum.total")}</span>
        <span>{formatAmount(order.totalIqd)}</span>
      </div>
      <ReceivedRows order={order} />
    </div>
  );
}
