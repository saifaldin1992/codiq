/** ق-487 — a plan is chosen, and named, by its name; its code stays inside. */
import "@/i18n/for-subjects"; // first: its words
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { SelectField } from "@/components/ui/field";
import { optional } from "@/lib/net";

type NamedPlan = { code: string; name: string };

export function usePlanNames() {
  const [plans, setPlans] = useState<NamedPlan[]>([]);
  useEffect(() => {
    void optional<{ plans: NamedPlan[] }>("/api/public/plans").then((list) =>
      setPlans(list?.plans ?? [])
    );
  }, []);
  return plans;
}

export const planName = (plans: NamedPlan[], code: string) =>
  plans.find((plan) => plan.code === code)?.name ?? code;

export function PlanSelect(props: {
  plans: NamedPlan[];
  value: string;
  onChange: (code: string) => void;
  /** What an empty choice means here. */
  empty: string;
  testId: string;
}) {
  return (
    <SelectField
      aria-label={t("subjects.plan")}
      value={props.value}
      onChange={(event) => props.onChange(event.target.value)}
      data-testid={props.testId}
    >
      <option value="">{props.empty}</option>
      {props.plans.map((plan) => (
        <option key={plan.code} value={plan.code}>
          {plan.name}
        </option>
      ))}
    </SelectField>
  );
}
