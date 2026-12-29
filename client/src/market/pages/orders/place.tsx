/** Where a market order goes — or, a pick-up (ق-525), where its buyer comes for it. */
import { ShopPlace } from "@/components/storefront/pickup";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import type { OrderDetail } from "./detail";

export function OrderPlace({ order }: { order: OrderDetail }) {
  const pickup = order.fulfilment === "pickup";
  const area = order.shippingAddressLine1 ?? order.shippingAddressLine2;
  return (
    <Card as="section" look="md" className="space-y-1 text-xs text-codiq-text-secondary">
      <p className="text-sm font-black text-codiq-text">
        {t(pickup ? "marketCheckout.pickup" : "marketCheckout.goesTo")}
      </p>
      {pickup ? (
        <CollectAt store={order.store} />
      ) : (
        <p>
          {order.customerName} · {order.governorateName} — {area}
          {order.shippingLandmark ? (
            <span className="block">
              {t("marketCheckout.landmark", { place: order.shippingLandmark })}
            </span>
          ) : null}
        </p>
      )}
    </Card>
  );
}

function CollectAt({ store }: { store: OrderDetail["store"] }) {
  const { addressLine, latitude, longitude } = store;
  if (latitude === null || longitude === null)
    return <p>{addressLine ?? t("marketCheckout.willCall")}</p>;
  return <ShopPlace place={{ addressLine, latitude, longitude }} />;
}
