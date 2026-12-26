/**
 * Ideas study K-7 — one product's performance, under its editor: units sold, goods and goods
 * profit per variant (completed orders), the rating shoppers see, and the latest orders holding
 * it. The server answers only to someone who may edit products (the profit is private); a
 * refusal simply hides the panel, as the cost panel does.
 */
import { t } from "@/i18n";
import { PanelNotRead } from "@/components/ui/not-read";
import { usePanelRead } from "@/hooks/usePanelRead";
import { numberFormat as number } from "@/lib/locale";
import { orderDateTime, orderStatusLabel } from "@/lib/customer-order-status";
import { Card } from "@/components/ui/card";

type VariantInsight = {
  variantId: string;
  name: string;
  unitsSold: number;
  goodsIqd: number;
  /** ق-532: absent for whoever may not see costs. */
  uncostedGoodsIqd?: number;
  profitIqd?: number;
};
type RecentOrder = {
  id: string;
  orderNumber: string;
  status: string;
  createdAt: string;
  quantity: number;
};
type Insights = {
  variants: VariantInsight[];
  rating: { average: number | null; count: number };
  recentOrders: RecentOrder[];
};

const muted = "text-[11px] text-codiq-text-muted";

function VariantLine({ variant, named }: { variant: VariantInsight; named: boolean }) {
  const amount = (value: number) => number.format(value);
  return (
    <li data-testid={`insights-variant-${variant.variantId}`} className="space-y-0.5">
      <p className="text-xs text-codiq-text">
        {named ? <span className="font-bold">{variant.name} · </span> : null}
        {variant.unitsSold
          ? [
              t("insights.units", { count: amount(variant.unitsSold) }),
              t("insights.goods", { amount: amount(variant.goodsIqd) }),
              variant.profitIqd === undefined
                ? null
                : t("insights.profit", { amount: amount(variant.profitIqd) }),
            ]
              .filter(Boolean)
              .join(" · ")
          : t("insights.noSales")}
      </p>
      {variant.uncostedGoodsIqd ? (
        <p className={muted}>
          {t("insights.uncosted", { amount: amount(variant.uncostedGoodsIqd) })}
        </p>
      ) : null}
    </li>
  );
}

function RecentOrders({ orders }: { orders: RecentOrder[] }) {
  if (!orders.length) return <p className={muted}>{t("insights.noOrders")}</p>;
  return (
    <ul className="divide-y divide-codiq-border text-xs">
      {orders.map((order) => (
        <li
          key={order.id}
          data-testid="insights-order"
          className="flex flex-wrap items-center justify-between gap-2 py-1.5"
        >
          <span className="font-bold text-codiq-text">
            {order.orderNumber}{" "}
            <span className="font-normal text-codiq-text-muted">
              {t("insights.quantity", { count: number.format(order.quantity) })}
            </span>
          </span>
          <span className="text-codiq-text-secondary">
            {orderStatusLabel(order.status)} · {orderDateTime(order.createdAt)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ProductInsightsPanel({ base, productId }: { base: string; productId: string }) {
  const read = usePanelRead<Insights>(`${base}/products/${productId}/insights`, "insights");
  const insights = read.view;
  if (!insights)
    return <PanelNotRead of={t("insights.title")} why={read.unread} onRetry={read.reload} />;
  const { rating } = insights;
  return (
    <Card
      as="section"
      look="sm line"
      data-testid={`insights-panel-${productId}`}
      className="mt-3 space-y-3"
    >
      <div>
        <h4 className="text-sm font-bold text-codiq-text">{t("insights.title")}</h4>
        <p className={`mt-1 ${muted}`}>{t("insights.hint")}</p>
      </div>
      <ul className="space-y-2">
        {insights.variants.map((variant) => (
          <VariantLine
            key={variant.variantId}
            variant={variant}
            named={insights.variants.length > 1}
          />
        ))}
      </ul>
      <p data-testid="insights-rating" className="text-xs text-codiq-text-secondary">
        {rating.average === null
          ? t("insights.noRating")
          : t("insights.rating", {
              average: number.format(rating.average),
              count: number.format(rating.count),
            })}
      </p>
      <div className="space-y-1">
        <h5 className="text-xs font-bold text-codiq-text">{t("insights.recent")}</h5>
        <RecentOrders orders={insights.recentOrders} />
      </div>
    </Card>
  );
}
