import { TicketPercent, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { iqd } from "@/lib/locale";
import type { OrderView } from "./sums";

/** Phase 20B-1: the coupon, tried before the order. */
export function CouponBox({ order }: { order: OrderView }) {
  const {
    appliedCoupon,
    clearCoupon,
    couponDraft,
    setCouponDraft,
    applyingCoupon,
    applyCoupon,
    couponError,
  } = order;
  return (
    <div className="mt-5 rounded-2xl bg-white/10 p-3">
      <label
        htmlFor="checkout-coupon"
        className="flex items-center gap-1.5 text-xs font-bold text-white/85"
      >
        <TicketPercent className="h-4 w-4" />
        كوبون خصم
      </label>
      {appliedCoupon ? (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-white/15 px-3 py-2 text-sm">
          <span className="font-black">{appliedCoupon.code}</span>
          <span className="text-xs">
            {appliedCoupon.freeShipping ? "شحن مجاني" : `خصم ${iqd(appliedCoupon.discountIqd)}`}
          </span>
          <IconButton icon={X} onClick={clearCoupon} label="إزالة الكوبون" />
        </div>
      ) : (
        <div className="mt-2 flex gap-2">
          <input
            id="checkout-coupon"
            value={couponDraft}
            onChange={(event) => setCouponDraft(event.target.value)}
            placeholder="أدخل رمز الكوبون"
            className="h-10 min-w-0 flex-1 rounded-xl border-0 bg-white/90 px-3 text-sm text-codiq-text outline-none placeholder:text-codiq-text-muted focus:ring-4 focus:ring-codiq-accent-soft"
          />
          <Button
            type="button"
            size="sm"
            disabled={applyingCoupon || !couponDraft.trim()}
            onClick={() => void applyCoupon()}
            className="h-10 bg-white/25 px-3 font-bold text-white hover:bg-white/35"
          >
            {applyingCoupon ? "جارٍ التحقق…" : "تطبيق"}
          </Button>
        </div>
      )}
      {couponError ? (
        <p role="alert" className="mt-2 text-xs leading-5 text-codiq-deep-caution">
          {couponError}
        </p>
      ) : appliedCoupon ? (
        <p className="mt-2 text-[11px] leading-5 text-white/70">
          يُعاد التحقق النهائي من الكوبون عند تأكيد الطلب.
        </p>
      ) : null}
    </div>
  );
}
