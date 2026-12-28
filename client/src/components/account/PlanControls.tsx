/**
 * ق-272, ق-457 — a merchant's plan on the owner's screen. A plan is chosen first; only then is it
 * asked whether its first month was paid, and how. The change itself waits for the owner's word on
 * what it does to the days already paid for (lib/plan-change.ts). A new choice, a change made or
 * «إلغاء» starts afresh, so a payment is never carried from one plan to the next. On a free month
 * he has bought no plan yet, so every one is a choice, the plan whose month it is among them.
 */
import { useState } from "react";
import { PaymentReceivedToggle } from "@/components/SubscriptionBilling";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import { t } from "@/i18n";
import { accountText, type PaymentMethod } from "@/lib/account";

export type PlanRow = {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  monthlyPriceIqd: number;
};

export function PlanControls(props: {
  merchant: { email: string; plan: { code: string } | null; isTrial?: boolean };
  plans: PlanRow[];
  busy: boolean;
  /** Resolves true once the plan has changed. */
  onMove: (planCode: string, paid: PaymentMethod | null) => Promise<boolean>;
}) {
  const { merchant, plans, busy } = props;
  const bought = merchant.isTrial ? undefined : merchant.plan?.code;
  const [chosen, setChosen] = useState<PlanRow | null>(null);
  const [paid, setPaid] = useState<PaymentMethod | null>(null);
  function choose(code: string | null) {
    const other = code !== bought;
    setChosen((other && plans.find((plan) => plan.code === code)) || null);
    setPaid(null);
  }
  async function move(plan: PlanRow) {
    if (await props.onMove(plan.code, paid)) choose(null);
  }
  return (
    <>
      <SelectField
        aria-label={t("fieldName.merchantPlan", { name: merchant.email })}
        data-testid="subscription-plan-select"
        fieldSize="sm"
        className="w-auto font-semibold"
        value={chosen?.code ?? bought ?? ""}
        disabled={busy}
        onChange={(event) => choose(event.target.value)}
      >
        {bought ? null : <option value="">{accountText("choosePlan")}</option>}
        {plans.map((plan) => (
          <option key={plan.code} value={plan.code}>
            {plan.name}
          </option>
        ))}
      </SelectField>
      {chosen && chosen.monthlyPriceIqd > 0 ? (
        <PaymentReceivedToggle paid={paid} disabled={busy} onChange={setPaid} />
      ) : null}
      {chosen ? (
        <span className="flex gap-2">
          <Button
            type="button"
            size="sm"
            data-testid="subscription-plan-move"
            disabled={busy}
            onClick={() => void move(chosen)}
          >
            {accountText("changePlan")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="subscription-plan-cancel"
            disabled={busy}
            onClick={() => choose(null)}
          >
            {accountText("cancel")}
          </Button>
        </span>
      ) : null}
    </>
  );
}
