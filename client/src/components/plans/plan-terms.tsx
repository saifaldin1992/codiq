/**
 * A plan's terms as the owner's editor holds them: the counted limits as typed text, and — ideas
 * study ل-13 — the features the plan opens, stored beside them as "1" or "0". A plan that says
 * nothing of a feature leaves it open, so only an unticked box writes "0".
 */
import { t } from "@/i18n";
import { percentToBps } from "@/lib/percent";
import { requireWhole } from "@/lib/whole-number";
import { PLAN_SWITCHES } from "@/lib/plan-switches";
import { OPT_IN_SWITCHES, type PlanSwitchCode } from "@shared/plans/switches";

/** As the server reads it: open unless "0" — an opt-in switch (ق-365) only when "1". */
const isOpen = (code: PlanSwitchCode, value: string | undefined) =>
  OPT_IN_SWITCHES.includes(code) ? value === "1" : value !== "0";

export const LIMIT_LABELS: Record<string, () => string> = {
  max_stores: () => t("planTerms.max_stores"),
  max_products: () => t("planTerms.max_products"),
  max_staff: () => t("planTerms.max_staff"),
  max_monthly_orders: () => t("planTerms.max_monthly_orders"),
  max_monthly_codes: () => t("planTerms.max_monthly_codes"),
  max_image_storage_mb: () => t("planTerms.max_image_storage_mb"),
};

const label = (key: string) =>
  LIMIT_LABELS[key]?.() ?? t(`planGate.feature.${key as (typeof PLAN_SWITCHES)[number]}`);

const limitsAsText = (limits: Record<string, number>): Record<string, string> =>
  Object.fromEntries(Object.entries(limits).map(([key, value]) => [key, String(value)]));

export type PlanTerms = {
  limits: Record<string, number>;
  /** ق-516: how many message codes a month of it brings. */
  monthlyCodes: number;
  /** What the plan opens, as its merchants have it. */
  switches: Record<string, boolean>;
};

/** ق-498: a plan's terms as they are in force: its counted limits and what it really opens. */
export const termsAsText = (plan: PlanTerms): Record<string, string> => ({
  ...limitsAsText({ ...plan.limits, max_monthly_codes: plan.monthlyCodes }),
  ...Object.fromEntries(Object.entries(plan.switches).map(([code, on]) => [code, on ? "1" : "0"])),
});

/** «2.5» → 250; a rate no plan can carry is said by the field's name. */
export function commissionBps(text: string) {
  const bps = percentToBps(text, 100);
  if (bps === null) throw new Error(t("planTerms.commissionInvalid"));
  return bps;
}

/** A new plan's form before the owner types anything (moved from PlansManager.tsx, size). */
export const EMPTY_PLAN_DRAFT = {
  code: "",
  name: "",
  price: "0",
  commission: "0",
  sortOrder: "10",
  limits: {
    ...limitsAsText(Object.fromEntries(Object.keys(LIMIT_LABELS).map((key) => [key, 0]))),
    // Each switch is said as its box shows it, so none is read from another (ق-539).
    ...Object.fromEntries(PLAN_SWITCHES.map((code) => [code, isOpen(code, undefined) ? "1" : "0"])),
  },
};
/** One limit's label and box, in both the edit and the create form. */
export const LIMIT_FIELD = "block space-y-1 text-[11px] font-semibold text-codiq-text-secondary";

export const wholeLimits = (limits: Record<string, string>) =>
  Object.fromEntries(Object.entries(limits).map(([k, v]) => [k, requireWhole(v, label(k))]));

export function PlanSwitchFields({
  limits,
  onChange,
  testPrefix,
}: {
  limits: Record<string, string>;
  onChange: (limits: Record<string, string>) => void;
  testPrefix: string;
}) {
  return (
    <fieldset className="mt-3 rounded-xl border border-codiq-border p-3">
      <legend className="px-1 text-[11px] font-bold text-codiq-text-secondary">
        {t("planGate.editorTitle")}
      </legend>
      <div className="grid grid-cols-2 gap-2">
        {PLAN_SWITCHES.map((code) => (
          <label key={code} className="flex items-center gap-2 text-xs text-codiq-text">
            <input
              type="checkbox"
              data-testid={`${testPrefix}-${code}`}
              checked={isOpen(code, limits[code])}
              onChange={(event) =>
                onChange({ ...limits, [code]: event.target.checked ? "1" : "0" })
              }
            />
            {label(code)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
