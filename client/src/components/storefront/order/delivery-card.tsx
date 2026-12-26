/** ق-483 — on the shopper's order: who receives it, where, and what he asked the store for. */
import { MapPin } from "lucide-react";
import { ShopPlace } from "@/components/storefront/pickup";
import { useStorefront } from "@/components/StorefrontProvider";
import { Card } from "@/components/ui/card";
import { arOrderDelivery as words } from "@/i18n/ar-order-delivery";
import type { CustomerOrder } from "@/lib/storefront-api";
import { governorateLabel } from "@shared/geo/governorates";

function linesOf(order: CustomerOrder): [string, string | null | undefined][] {
  const governorate = order.shippingGovernorate
    ? governorateLabel(order.shippingGovernorate)
    : null;
  // The city of Baghdad's governorate is Baghdad: said once.
  const city = order.shippingAddressLine2 === governorate ? null : order.shippingAddressLine2;
  const where = [governorate, city, order.shippingAddressLine1];
  const pickup = order.fulfilment === "pickup";
  return [
    [words.recipient, order.customerName],
    [words.phone, order.recipientPhone],
    [words.secondPhone, order.secondPhone],
    [words.address, pickup ? null : where.filter(Boolean).join(words.between)],
    [words.landmark, pickup ? null : order.shippingLandmark],
    [words.payment, words.methods[order.paymentMethodCode ?? ""]],
    [words.note, order.customerNote],
  ];
}

export function DeliveryCard({ order }: { order: CustomerOrder }) {
  const pickup = order.fulfilment === "pickup";
  const { config } = useStorefront();
  return (
    <Card as="section" look="lg line" data-testid="order-delivery">
      <div className="flex items-center gap-2">
        <MapPin className="h-5 w-5 text-codiq-accent" />
        <h2 className="font-black text-codiq-text">{pickup ? words.pickup : words.title}</h2>
      </div>
      {pickup && config?.pickup ? (
        <ShopPlace place={{ ...config.pickup, addressLine: config.contact?.addressLine }} />
      ) : null}
      <dl className="mt-4 space-y-2.5 text-sm">
        {linesOf(order).map(([label, value]) =>
          value ? (
            <div key={label} className="flex flex-wrap gap-x-3">
              <dt className="w-28 shrink-0 text-codiq-text-muted">{label}</dt>
              <dd className="min-w-0 flex-1 whitespace-pre-line break-words font-semibold text-codiq-text-secondary">
                {label === words.phone || label === words.secondPhone ? (
                  <bdi dir="ltr">{value}</bdi>
                ) : (
                  value
                )}
              </dd>
            </div>
          ) : null
        )}
      </dl>
    </Card>
  );
}
