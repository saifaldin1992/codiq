/**
 * ق-503 — «كل ما في الباقات»: the plans side by side, each number and each feature as it is sold.
 * On the public page the recommended plan's column is coloured, on «باقتي واشتراكي» his own.
 */
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";
import { cn } from "@/lib/utils";
import type { PlanSwitchCode } from "@shared/plans/switches";
import { limitOf, limitText, opens, type SoldPlan, storageText, TOLD_SWITCHES } from "./plan-words";

type Row = { key: string; name: string; of: (plan: SoldPlan) => ReactNode };

const Yes = () => (
  <>
    <Check className="mx-auto h-5 w-5 text-codiq-success" strokeWidth={3} aria-hidden="true" />
    <span className="sr-only">{t("plans.yes")}</span>
  </>
);
const No = () => <span className="text-codiq-text-muted">{t("plans.no")}</span>;

/** A number of a plan; one agreed with the merchant has none written. */
const agreed = (plan: SoldPlan, text: string) => (plan.byAgreement ? t("plans.agreed") : text);
const priceText = (amount: number) => (amount > 0 ? iqd(amount) : t("plans.free"));
const least = (plan: SoldPlan) =>
  plan.byAgreement
    ? t("plans.from", { price: iqd(plan.monthlyPriceIqd) })
    : priceText(plan.monthlyPriceIqd);

const priceRows = (): Row[] => [
  { key: "price", name: t("plans.table.price"), of: least },
  {
    key: "year",
    name: t("plans.table.year"),
    of: (plan) => agreed(plan, priceText(plan.annualPriceIqd)),
  },
];

const limitRow = (key: string, name: string, feature: string, said = limitText): Row => ({
  ...{ key, name },
  of: (plan) => agreed(plan, said(limitOf(plan, feature))),
});

const limitRows = (): Row[] => [
  limitRow("orders", t("plans.table.orders"), "max_monthly_orders"),
  limitRow("sales", t("plans.table.sales"), "max_monthly_sales"),
  limitRow("products", t("planTerms.max_products"), "max_products"),
  limitRow("categories", t("planTerms.max_categories"), "max_categories"),
  limitRow("staff", t("planTerms.max_staff"), "max_staff"),
  limitRow("stores", t("planTerms.max_stores"), "max_stores"),
  limitRow("codes", t("plans.table.codes"), "max_monthly_codes"),
  limitRow("images", t("plans.mine.images"), "max_image_storage_mb", storageText),
];

const switchRow = (code: PlanSwitchCode): Row => ({
  key: code,
  name: code === "custom_domain" ? t("plans.domain") : t(`planGate.feature.${code}`),
  of: (plan) => (opens(plan, code) ? <Yes /> : <No />),
});

const commissionRow = (): Row => ({
  key: "commission",
  name: t("plans.table.commission"),
  of: (plan) =>
    plan.commissionPercent > 0
      ? t("count.percent", { n: plan.commissionPercent })
      : t("plans.table.noCommission"),
});

export function PlanTable(props: {
  plans: SoldPlan[];
  /** The plan whose column is coloured. */
  marked: string | undefined;
  /** Left out where the cards above already say it. */
  prices?: boolean;
  className?: string;
}) {
  const rows = [
    ...(props.prices ? priceRows() : []),
    ...limitRows(),
    ...TOLD_SWITCHES.map(switchRow),
    commissionRow(),
  ];
  const cell = (plan: SoldPlan) =>
    cn("px-3 py-3 text-center", plan.code === props.marked && "bg-codiq-accent-soft");
  return (
    // `relative`: the words for a screen reader stay inside what scrolls, not beside the page.
    <Card className={cn("relative overflow-x-auto p-2 sm:px-5", props.className)}>
      <table data-testid="plan-comparison" className="w-full min-w-[520px] text-sm">
        <thead>
          <tr>
            <th scope="col" className="px-3 py-3 text-start">
              {t("plans.table")}
            </th>
            {props.plans.map((plan) => (
              <th key={plan.code} scope="col" className={cell(plan)}>
                {plan.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.key}
              className="border-t border-codiq-border"
              data-testid={`plan-row-${row.key}`}
            >
              <th scope="row" className="px-3 py-3 text-start font-semibold text-codiq-text">
                {row.name}
              </th>
              {props.plans.map((plan) => (
                <td key={plan.code} className={cell(plan)}>
                  {row.of(plan)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
