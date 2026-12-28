/** ق-503 — a plan's numbers in words: one saying for its card, the table and «باقتي واشتراكي». */
import { t } from "@/i18n";
import { num } from "@/lib/locale";
import { isUnlimited } from "@shared/plans/limits";
import { NOT_SOLD_YET, PLAN_SWITCH_CODES } from "@shared/plans/switches";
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
  | "byAgreement"
  | "switches"
>;

/** What a merchant is told a plan opens. */
export const TOLD_SWITCHES = PLAN_SWITCH_CODES.filter((code) => !NOT_SOLD_YET.includes(code));

export const limitOf = (plan: SoldPlan, key: string) => plan.limits[key] ?? 0;
/** A plan from before the switches says nothing of them: open. */
export const opens = (plan: SoldPlan, code: string) => plan.switches?.[code] !== false;

/** «٦٠٠», «بلا حد». */
export const limitText = (count: number) =>
  isUnlimited(count) ? t("plans.unlimited") : num(count);

const countedStaff = (count: number) =>
  isUnlimited(count)
    ? t("plans.staff.unlimited")
    : counted(count, {
        one: t("plans.staff.one"),
        two: t("plans.staff.two"),
        few: t("plans.staff.few"),
        many: t("plans.staff.many"),
      });

const countedCodes = (count: number) =>
  counted(count, {
    one: t("plans.code.one"),
    two: t("plans.code.two"),
    few: t("plans.code.few"),
    many: t("plans.code.many"),
  });

export const countedSales = (count: number) =>
  counted(count, {
    one: t("plans.sale.one"),
    two: t("plans.sale.two"),
    few: t("plans.sale.few"),
    many: t("plans.sale.many"),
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
/** ق-560: the till's sales of a month. */
export function salesText(plan: SoldPlan) {
  const count = limitOf(plan, "max_monthly_sales");
  if (isUnlimited(count)) return t("plans.tillSales.unlimited");
  return t("plans.tillSales", { sales: countedSales(count) });
}
export const staffText = (plan: SoldPlan) => countedStaff(limitOf(plan, "max_staff"));
/** ق-558: the codes of a month, and what the orders after them have. */
export const codesText = (plan: SoldPlan) =>
  t("plans.codes", { codes: countedCodes(limitOf(plan, "max_monthly_codes")) });
/** «باقة 85», for the plan agreed with a merchant: it has everything the largest one sold has. */
export const largestSold = (plans: SoldPlan[]) =>
  plans.filter((plan) => !plan.byAgreement).sort((a, b) => b.monthlyPriceIqd - a.monthlyPriceIqd)[0]
    ?.name;
