/**
 * ع-6 — the coupon list in tabs: all, or one state. The server keeps the state (`?state=`), so
 * a tab pages correctly however many coupons the store holds.
 */
import { t } from "@/i18n";
import { type CouponState, COUPON_STATES } from "./shared";
import { Chip } from "@/components/ui/chip";

export type CouponTab = CouponState | "all";

export function CouponStateTabs({
  tab,
  onChange,
}: {
  tab: CouponTab;
  onChange: (tab: CouponTab) => void;
}) {
  const tabs: CouponTab[] = ["all", ...COUPON_STATES];
  return (
    <div role="tablist" aria-label={t("coupon.tab.label")} className="flex flex-wrap gap-2">
      {tabs.map((value) => (
        <Chip
          on={tab === value}
          key={value}
          role="tab"
          data-testid={`coupon-tab-${value}`}
          onClick={() => onChange(value)}
        >
          {t(value === "all" ? "coupon.tab.all" : `coupon.state.${value}`)}
        </Chip>
      ))}
    </div>
  );
}
