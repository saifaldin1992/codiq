/**
 * One coupon in the list. Split from manager.tsx (ع-6) with the same test ids; the badge now
 * shows the coupon's STATE (what it does at checkout now), not only whether it is switched on.
 */
import { Pencil, Power, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { LOCALE } from "@/lib/locale";
import { type Coupon, type CouponState, couponValueLabel, kindLabels, money } from "./shared";

const STATE_TONE: Record<CouponState, string> = {
  active: "bg-codiq-success-soft text-codiq-success",
  scheduled: "bg-codiq-accent-soft text-codiq-accent-on-soft",
  paused: "bg-codiq-danger-soft text-codiq-danger-on-soft",
  exhausted: "bg-codiq-canvas text-codiq-text-muted",
  expired: "bg-codiq-canvas text-codiq-text-muted",
};

const day = (iso: string) => new Date(iso).toLocaleDateString(LOCALE);

function CouponTerms({ coupon }: { coupon: Coupon }) {
  return (
    <>
      <p className="mt-2 text-xs text-codiq-text-muted">
        {couponValueLabel(coupon)}
        {coupon.minSubtotalIqd
          ? t("coupon.card.minSubtotal", { amount: money.format(coupon.minSubtotalIqd) })
          : ""}
        {coupon.maxUsesTotal ? t("coupon.card.maxUsesTotal", { count: coupon.maxUsesTotal }) : ""}
        {coupon.maxUsesPerCustomer
          ? t("coupon.card.maxUsesPerCustomer", { count: coupon.maxUsesPerCustomer })
          : ""}
      </p>
      <p className="mt-1 text-xs text-codiq-text-muted">
        {t("coupon.card.used", { count: coupon.redemptionCount })}
        {coupon.startsAt ? t("coupon.card.starts", { date: day(coupon.startsAt) }) : ""}
        {coupon.endsAt ? t("coupon.card.ends", { date: day(coupon.endsAt) }) : ""}
      </p>
      {coupon.customerGroup ? (
        <p data-testid="coupon-group-tag" className="mt-1 text-xs font-bold text-codiq-accent">
          {t("coupon.card.group", { name: coupon.customerGroup.name })}
        </p>
      ) : null}
      {coupon.campaignTag ? (
        <p
          data-testid="coupon-campaign-tag"
          className="mt-1 text-xs font-bold text-codiq-text-secondary"
        >
          {t("coupon.card.campaign", { name: coupon.campaignTag })}
        </p>
      ) : null}
    </>
  );
}

export function CouponCard({
  coupon,
  busy,
  onEdit,
  onToggle,
  onRemove,
}: {
  coupon: Coupon;
  busy: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const danger = "border-codiq-danger-border text-codiq-danger-hover hover:bg-codiq-danger-soft";
  const success = "border-codiq-success-border text-codiq-success hover:bg-codiq-success-soft";
  return (
    <article
      data-testid={`coupon-row-${coupon.code}`}
      className="rounded-2xl border border-codiq-border bg-codiq-surface p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-black text-codiq-text">{coupon.code}</h3>
            <span className="rounded-full bg-codiq-accent-soft px-2.5 py-1 text-[11px] font-bold text-codiq-accent-on-soft">
              {kindLabels[coupon.kind]}
            </span>
            <span
              data-testid={`coupon-state-${coupon.code}`}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATE_TONE[coupon.state]}`}
            >
              {t(`coupon.state.${coupon.state}`)}
            </span>
          </div>
          <CouponTerms coupon={coupon} />
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onEdit}>
            <Pencil className="ml-1 h-3.5 w-3.5" />
            {t("coupon.card.edit")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            data-testid={`coupon-toggle-${coupon.code}`}
            className={coupon.isActive ? danger : success}
            onClick={onToggle}
          >
            <Power className="ml-1 h-3.5 w-3.5" />
            {t(coupon.isActive ? "coupon.card.pause" : "coupon.card.activate")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            data-testid={`coupon-delete-${coupon.code}`}
            className={danger}
            onClick={onRemove}
          >
            <Trash2 className="ml-1 h-3.5 w-3.5" />
            {t("coupon.card.remove")}
          </Button>
        </div>
      </div>
    </article>
  );
}
