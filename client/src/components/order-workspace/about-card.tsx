/** Where the order came from, and — for the platform — whose it is. */
import { t } from "@/i18n";
import { Card } from "@/components/ui/card";
import { OrderFact, PaymentStatusFact } from "./fact";
import type { Order, Scope } from "./shared";

const SOURCES = ["storefront", "market", "pos", "manual", "exchange"] as const;

/** ق-471: the source in the merchant's words, never the code the server keeps. */
function sourceLabel(order: Order) {
  const source = order.source === "storefront" && order.viaMarket ? "market" : order.source;
  const known = SOURCES.find((entry) => entry === source);
  return t(`orderPage.source.${known ?? "other"}`);
}

export function AboutCard({ order, scope }: { order: Order; scope: Scope }) {
  return (
    <Card as="section" look="lg soft">
      <h3 className="text-base font-bold text-codiq-text">{t("orderPage.about")}</h3>
      <div className="mt-4 space-y-3 text-sm">
        <PaymentStatusFact status={order.paymentStatus} />
        <OrderFact label={t("orderPage.source")}>{sourceLabel(order)}</OrderFact>
        {scope.kind === "platform" && order.store ? (
          <>
            <OrderFact label={t("orderPage.store")}>{order.store.name}</OrderFact>
            <OrderFact label={t("orderPage.merchant")}>
              {order.store.merchant?.businessName ?? "—"}
            </OrderFact>
          </>
        ) : null}
      </div>
    </Card>
  );
}
