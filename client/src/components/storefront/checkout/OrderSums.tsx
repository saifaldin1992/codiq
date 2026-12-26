import { Store, Truck } from "lucide-react";
import { BundleSavingLines } from "@/components/storefront/bundles/cart-saving";
import { DeliveryWindow } from "@/components/storefront/delivery-window";
import { FreeDeliveryLine } from "@/components/storefront/free-delivery-line";
import { t } from "@/i18n";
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
    fee,
    typing,
    left,
    payableForGoods,
    pickup,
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
          {pickup ? <Store className="h-4 w-4" /> : <Truck className="h-4 w-4" />}
          {pickup ? t("pickup.self") : "التوصيل"}
          {knownDelivery?.governorate ? ` — ${knownDelivery.governorate}` : ""}
        </span>
        <strong className="tabular-nums">
          {loadingQuote
            ? "جارٍ الحساب…"
            : knownDelivery && fee === 0
              ? pickup
                ? t("pickup.none")
                : "مجاني"
              : knownDelivery && fee !== undefined
                ? iqd(fee)
                : typing
                  ? "اختر المحافظة"
                  : "غير متاح"}
        </strong>
      </div>
      <DeliveryWindow days={knownDelivery?.days} />
      <FreeDeliveryLine left={left} goodsIqd={payableForGoods} />
    </div>
  );
}
