/**
 * The store's coupons — shared. Split verbatim from CouponsManager.tsx (review batch 7, ت-٣);
 * CouponsManager.tsx re-exports what it always exported.
 */
import { baghdadDayOf, dayEndIso, dayStartIso } from "@/lib/baghdad-time";
import { LOCALE } from "@/lib/locale";

export type CouponKind = "percent" | "fixed" | "free_shipping";
export const COUPON_KINDS: CouponKind[] = ["percent", "fixed", "free_shipping"];
/** ع-6: what the coupon does at checkout now — the server decides (coupon-admin.service.ts). */
export type CouponState = "active" | "scheduled" | "paused" | "exhausted" | "expired";
export const COUPON_STATES: CouponState[] = [
  "active",
  "scheduled",
  "paused",
  "exhausted",
  "expired",
];

export type Coupon = {
  id: string;
  code: string;
  kind: CouponKind;
  percentOff: number | null;
  amountOffIqd: number | null;
  minSubtotalIqd: number;
  maxUsesTotal: number | null;
  maxUsesPerCustomer: number | null;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  /** ت-2: the one customer group the coupon is kept for; null is every customer. */
  customerGroup: { id: string; name: string } | null;
  /** ع-6: the campaign the usage report groups this coupon under; null is none. */
  campaignTag?: string | null;
  redemptionCount: number;
  state: CouponState;
  createdAt: string;
};

export const money = new Intl.NumberFormat(LOCALE);

export const kindLabels: Record<CouponKind, string> = {
  percent: "نسبة مئوية",
  fixed: "مبلغ ثابت",
  free_shipping: "شحن مجاني",
};

export type Draft = {
  code: string;
  kind: CouponKind;
  percentOff: string;
  amountOffIqd: string;
  minSubtotalIqd: string;
  maxUsesTotal: string;
  maxUsesPerCustomer: string;
  startsAt: string;
  endsAt: string;
  /** "" is every customer. */
  customerGroupId: string;
  /** "" is no campaign. */
  campaignTag: string;
};

export const emptyDraft: Draft = {
  code: "",
  kind: "percent",
  percentOff: "10",
  amountOffIqd: "",
  minSubtotalIqd: "0",
  maxUsesTotal: "",
  maxUsesPerCustomer: "",
  startsAt: "",
  endsAt: "",
  customerGroupId: "",
  campaignTag: "",
};

export { dashboardFetch as api } from "@/lib/dashboard-api";

/** The editor's draft of a stored coupon — the inverse of `draftBody`, beside it. */
export function draftOf(coupon: Coupon): Draft {
  return {
    code: coupon.code,
    kind: coupon.kind,
    percentOff: coupon.percentOff ? String(coupon.percentOff) : "10",
    amountOffIqd: coupon.amountOffIqd ? String(coupon.amountOffIqd) : "",
    minSubtotalIqd: String(coupon.minSubtotalIqd),
    maxUsesTotal: coupon.maxUsesTotal ? String(coupon.maxUsesTotal) : "",
    maxUsesPerCustomer: coupon.maxUsesPerCustomer ? String(coupon.maxUsesPerCustomer) : "",
    // Review batch 7, ت-١: the Baghdad day of each instant (a UTC slice showed the day before).
    startsAt: coupon.startsAt ? baghdadDayOf(coupon.startsAt) : "",
    endsAt: coupon.endsAt ? baghdadDayOf(coupon.endsAt) : "",
    customerGroupId: coupon.customerGroup?.id ?? "",
    campaignTag: coupon.campaignTag ?? "",
  };
}

export function draftBody(draft: Draft) {
  return {
    code: draft.code.trim(),
    kind: draft.kind,
    ...(draft.kind === "percent" ? { percentOff: Number(draft.percentOff) } : {}),
    ...(draft.kind === "fixed" ? { amountOffIqd: Number(draft.amountOffIqd) } : {}),
    minSubtotalIqd: Number(draft.minSubtotalIqd) || 0,
    maxUsesTotal: draft.maxUsesTotal ? Number(draft.maxUsesTotal) : null,
    maxUsesPerCustomer: draft.maxUsesPerCustomer ? Number(draft.maxUsesPerCustomer) : null,
    // Review batch 7, ت-١: from the start of the chosen Baghdad day to the END of the last one —
    // `new Date("…-30")` is UTC midnight, so «ينتهي ٣٠» ended at 03:00 on the 30th.
    startsAt: draft.startsAt ? dayStartIso(draft.startsAt) : null,
    endsAt: draft.endsAt ? dayEndIso(draft.endsAt) : null,
    customerGroupId: draft.customerGroupId || null,
    campaignTag: draft.campaignTag.trim() || null,
  };
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-right">
      <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">
        {label}
      </span>
      {children}
    </label>
  );
}

export const inputClass =
  "w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3.5 py-2.5 text-sm text-codiq-text outline-none transition focus:border-codiq-accent focus:ring-4 focus:ring-codiq-accent/10";

export function couponValueLabel(coupon: Coupon) {
  if (coupon.kind === "percent") return `خصم ${coupon.percentOff}%`;
  if (coupon.kind === "fixed") return `خصم ${money.format(coupon.amountOffIqd ?? 0)} د.ع`;
  return "شحن مجاني";
}
