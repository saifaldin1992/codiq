import { Truck } from "lucide-react";
import { BundleSavingLines } from "@/components/storefront/bundles/cart-saving";
import { DeliveryWindow } from "@/components/storefront/delivery-window";
import { iqd } from "@/lib/locale";
import type { OrderView } from "./sums";

/** What the total is made of. */
export function Sums({ order }: { order: OrderView }) {
  const {
    subtotal,
    bundleSaving,
    couponOff,
    appliedCoupon,
    loyaltyDiscount,
    knownDelivery,
    loadingQuote,
    freeFee,
    guestMode,
  } = order;
  return (
    <div className="mt-5 space-y-3 text-sm">
      <div className="flex justify-between">
        <span>إجمالي المنتجات</span>
        <strong className="tabular-nums">{iqd(subtotal)}</strong>
      </div>
      <BundleSavingLines saving={bundleSaving} look="checkout" />
      {couponOff > 0 ? (
        <div className="flex justify-between text-codiq-deep-positive">
          <span>الخصم ({appliedCoupon?.code})</span>
          <strong className="tabular-nums">-{iqd(couponOff)}</strong>
        </div>
      ) : null}
      {loyaltyDiscount > 0 ? (
        <div className="flex justify-between text-codiq-deep-positive">
          <span>خصم النقاط</span>
          <strong className="tabular-nums">-{iqd(loyaltyDiscount)}</strong>
        </div>
      ) : null}
      <div className="flex justify-between">
        <span className="flex items-center gap-1.5">
          <Truck className="h-4 w-4" />
          التوصيل{knownDelivery ? ` — ${knownDelivery.governorate}` : ""}
        </span>
        <strong className="tabular-nums">
          {loadingQuote
            ? "جارٍ الحساب…"
            : freeFee && knownDelivery
              ? "مجاني"
              : knownDelivery
                ? iqd(knownDelivery.amountIqd)
                : guestMode
                  ? "اختر المحافظة"
                  : "غير متاح"}
        </strong>
      </div>
      <DeliveryWindow days={knownDelivery?.days} />
    </div>
  );
}
