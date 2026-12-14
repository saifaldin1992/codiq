/**
 * Ideas study ح-3 — the merchant's plan comparison: every published plan side
 * by side, its monthly and annual price and its limits, the current one marked.
 * The «طلب ترقية» buttons under it are the same owner-reviewed queue as before.
 */
import { LIMIT_LABELS, countedNoun, money, type PublicPlan } from "@/pages/home/content";
import { t } from "@/i18n";
import { PLAN_SWITCHES } from "@/lib/plan-switches";

export type ComparedPlan = Pick<
  PublicPlan,
  "code" | "name" | "monthlyPriceIqd" | "annualPriceIqd" | "limits" | "switches"
>;

function limitText(limit: number | undefined, forms: (typeof LIMIT_LABELS)[number][1]) {
  if (typeof limit !== "number" || limit <= 0) return "—";
  const counted = countedNoun(limit, forms);
  return counted.number ? `${counted.number} ${counted.noun}` : counted.noun;
}

export function PlanComparison({
  plans,
  currentCode,
}: {
  plans: ComparedPlan[];
  currentCode: string;
}) {
  if (plans.length < 2) return null;
  const cell = "border-b border-codiq-border px-3 py-2";
  return (
    <div className="mb-6 overflow-x-auto rounded-2xl border border-codiq-border">
      <table data-testid="plan-comparison" className="w-full min-w-[520px] text-xs">
        <thead className="bg-codiq-surface-sunken text-codiq-text">
          <tr>
            <th className={`${cell} text-right`}>{t("planComparison.title")}</th>
            {plans.map((plan) => (
              <th
                key={plan.code}
                className={`${cell} text-center ${plan.code === currentCode ? "text-codiq-accent" : ""}`}
              >
                {plan.name}
                {plan.code === currentCode ? ` · ${t("planComparison.current")}` : ""}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="text-codiq-text-secondary">
          <tr>
            <td className={cell}>{t("planComparison.monthly")}</td>
            {plans.map((plan) => (
              <td key={plan.code} className={`${cell} text-center tabular-nums`}>
                {plan.monthlyPriceIqd
                  ? money.format(plan.monthlyPriceIqd)
                  : t("planComparison.free")}
              </td>
            ))}
          </tr>
          <tr>
            <td className={cell}>{t("planComparison.annual")}</td>
            {plans.map((plan) => (
              <td key={plan.code} className={`${cell} text-center tabular-nums`}>
                {plan.annualPriceIqd ? money.format(plan.annualPriceIqd) : "—"}
              </td>
            ))}
          </tr>
          {LIMIT_LABELS.map(([key, forms]) => (
            <tr key={key}>
              <td className={cell}>{forms.few}</td>
              {plans.map((plan) => (
                <td key={plan.code} className={`${cell} text-center`}>
                  {limitText(plan.limits[key], forms)}
                </td>
              ))}
            </tr>
          ))}
          <PlanSwitchRows plans={plans} cell={cell} />
        </tbody>
      </table>
    </div>
  );
}

/** ل-13: what each plan opens; a plan from before the switches says nothing → open. */
function PlanSwitchRows({ plans, cell }: { plans: ComparedPlan[]; cell: string }) {
  return (
    <>
      {PLAN_SWITCHES.map((code) => (
        <tr key={code} data-testid={`plan-switch-row-${code}`}>
          <td className={cell}>{t(`planGate.feature.${code}`)}</td>
          {plans.map((plan) => (
            <td key={plan.code} className={`${cell} text-center`}>
              {plan.switches?.[code] === false ? t("planGate.shut") : t("planGate.open")}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
