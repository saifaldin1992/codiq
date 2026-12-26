import type { ReactNode } from "react";
import { t } from "@/i18n";
import { paymentStatusLabel } from "@/lib/payment-status";
import { governorateLabel } from "@shared/geo/governorates";

/** The small label above a fact in the order side panel. */
export function OrderFactLabel({ children, warning }: { children: ReactNode; warning?: boolean }) {
  const tone = warning ? "text-codiq-warning" : "text-codiq-text-muted";
  return <span className={`block text-[11px] font-bold ${tone}`}>{children}</span>;
}

/** One labelled fact in the order side panel: the label, then its value. */
export function OrderFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p>
      <OrderFactLabel>{label}</OrderFactLabel>
      <span className="mt-1 block font-semibold text-codiq-text-secondary">{children}</span>
    </p>
  );
}

/** «حالة الدفع» in the platform's own words, never the code the server keeps. */
export function PaymentStatusFact({ status }: { status: string }) {
  return <OrderFact label={t("orders.paymentStatus")}>{paymentStatusLabel(status)}</OrderFact>;
}

type Place = Record<
  "shippingGovernorate" | "shippingAddressLine1" | "shippingAddressLine2",
  string | null
> & { shippingLandmark?: string | null; fulfilment?: string };

/** Where the parcel goes, the governorate by its Arabic name. */
export function OrderAddress({ order }: { order: Place }) {
  if (order.fulfilment === "pickup")
    return <OrderFact label={t("pickupOrder.badge")}>{t("pickupOrder.address")}</OrderFact>;
  const place = order.shippingGovernorate && governorateLabel(order.shippingGovernorate);
  if (!place && !order.shippingAddressLine1)
    return <p className="text-xs leading-6 text-codiq-text-muted">{t("orders.address.none")}</p>;
  return (
    <p>
      <OrderFactLabel>{t("orders.address")}</OrderFactLabel>
      <span className="mt-1 block font-semibold leading-6 text-codiq-text-secondary">
        {[place, order.shippingAddressLine1, order.shippingAddressLine2]
          .filter(Boolean)
          .join(" — ")}
      </span>
      {order.shippingLandmark ? (
        <span className="block font-semibold leading-6 text-codiq-text-secondary">
          {t("invoice.landmark", { place: order.shippingLandmark })}
        </span>
      ) : null}
    </p>
  );
}
