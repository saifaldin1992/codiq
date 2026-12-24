/** ق-503 — a plan's numbers in words: one saying for its card, the table and «باقتي واشتراكي». */
import { t } from "@/i18n";
import { num } from "@/lib/locale";
import { PLAN_SWITCH_CODES, type PlanSwitchCode } from "@shared/plans/switches";
import { counted, countedOrders, countedProducts, type PublicPlan } from "@/lib/offer";

export type SoldPlan = Pick<
  PublicPlan,
  | "code"
  | "name"
  | "monthlyPriceIqd"
  | "annualPriceIqd"
  | "commissionPercent"
  | "isRecommended"
  | "limits"
  | "switches"
>;

/** What works for nobody yet is not written on the prices: ق-365 waits for the lawyer. */
const NOT_SOLD_YET: readonly PlanSwitchCode[] = ["customer_reliability"];
/** What a merchant is told a plan opens. */
export const TOLD_SWITCHES = PLAN_SWITCH_CODES.filter((code) => !NOT_SOLD_YET.includes(code));

export const limitOf = (plan: SoldPlan, key: string) => plan.limits[key] ?? 0;
/** A plan from before the switches says nothing of them: open. */
export const opens = (plan: SoldPlan, code: string) => plan.switches?.[code] !== false;

const countedStaff = (count: number) =>
  counted(count, {
    one: t("plans.staff.one"),
    two: t("plans.staff.two"),
    few: t("plans.staff.few"),
    many: t("plans.staff.many"),
  });

/** «٣ أشهر مجاناً» on the yearly choice (ق-288, ق-390). */
export const freeMonths = (count: number) =>
  t("plans.freeMonths", {
    months: counted(count, {
      one: t("plans.month.one"),
      two: t("plans.month.two"),
      few: t("plans.month.few"),
      many: t("plans.month.many"),
    }),
  });

/** «٢٠٠ م.ب», «٢ غ.ب». */
export const storageText = (megabytes: number) =>
  megabytes >= 1024
    ? t("plans.gigabytes", { n: num(Math.round((megabytes / 1024) * 10) / 10) })
    : t("plans.megabytes", { n: num(megabytes) });

export const ordersText = (plan: SoldPlan) => countedOrders(limitOf(plan, "max_monthly_orders"));
export const productsText = (plan: SoldPlan) => countedProducts(limitOf(plan, "max_products"));
export const staffText = (plan: SoldPlan) => countedStaff(limitOf(plan, "max_staff"));
