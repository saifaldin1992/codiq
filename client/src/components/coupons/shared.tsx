/**
 * The store's coupons — shared. Split verbatim from CouponsManager.tsx (review batch 7, ت-٣);
 * CouponsManager.tsx re-exports what it always exported.
 */
import { baghdadDayOf, dayEndIso, dayStartIso } from "@/lib/baghdad-time";

export type CouponKind = "percent" | "fixed" | "free_shipping";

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
  redemptionCount: number;
  createdAt: string;
};

export const money = new Intl.NumberFormat("ar-IQ");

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
};

function apiError(payload: unknown) {
  if (typeof payload === "object" && payload && "error" in payload) {
    const error = (payload as { error?: { message?: string } }).error;
    return error?.message ?? "تعذر إتمام العملية.";
  }
  return "تعذر إتمام العملية.";
}

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { credentials: "same-origin", ...init });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(apiError(payload));
  return payload as T;
}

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
  };
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-right">
      <span className="mb-1.5 block text-xs font-bold text-[var(--codiq-text-secondary)]">
        {label}
      </span>
      {children}
    </label>
  );
}

export const inputClass =
  "w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3.5 py-2.5 text-sm text-[var(--codiq-text)] outline-none transition focus:border-[var(--codiq-accent)] focus:ring-4 focus:ring-[var(--codiq-accent)]/10";

export function couponValueLabel(coupon: Coupon) {
  if (coupon.kind === "percent") return `خصم ${coupon.percentOff}%`;
  if (coupon.kind === "fixed") return `خصم ${money.format(coupon.amountOffIqd ?? 0)} د.ع`;
  return "شحن مجاني";
}
