/**
 * ع-6 — the coupon list in tabs: all, or one state. The server keeps the state (`?state=`), so
 * a tab pages correctly however many coupons the store holds.
 */
import { t } from "@/i18n";
import { type CouponState, COUPON_STATES } from "./shared";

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
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={tab === value}
          data-testid={`coupon-tab-${value}`}
          onClick={() => onChange(value)}
          className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
            tab === value
              ? "bg-codiq-accent text-codiq-on-fill"
              : "bg-codiq-surface text-codiq-text-secondary hover:bg-codiq-accent-soft"
          }`}
        >
          {t(value === "all" ? "coupon.tab.all" : `coupon.state.${value}`)}
        </button>
      ))}
    </div>
  );
}
