/**
 * ق-409 — the owner writes down a payment on a merchant's account: which way, how much, how and
 * when. What is in the form is one payment: pressing twice, or again after a lost answer, sends
 * the same `requestId`; changing a field makes it another payment.
 */
import { useState, type ReactNode } from "react";
import { DateField } from "@/components/ui/date-field";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { NumberField } from "@/components/ui/number-field";
import { Notice } from "@/components/ui/notice";
import {
  accountText as say,
  failureText,
  paidAtOf,
  PAYMENT_METHODS,
  type PaymentMethod,
} from "@/lib/account";
import { baghdadToday } from "@/lib/baghdad-time";
import { dashboardApi } from "@/lib/dashboard-api";
import { numberFormat } from "@/lib/locale";

/** Read from its form by name, or held by the caller when it is given a value. */
export function PaymentMethodField(props: {
  disabled?: boolean;
  value?: PaymentMethod;
  onChange?: (method: PaymentMethod) => void;
}) {
  return (
    <SelectField
      name="method"
      aria-label={say("method")}
      fieldSize="sm"
      className="w-auto font-semibold"
      value={props.value}
      defaultValue={props.value ? undefined : "zaincash"}
      onChange={(event) => props.onChange?.(event.target.value as PaymentMethod)}
      disabled={props.disabled}
    >
      {PAYMENT_METHODS.map(([code, label]) => (
        <option key={code} value={code}>
          {label}
        </option>
      ))}
    </SelectField>
  );
}

/** The day the money came; read and held as the method is. */
export function PaidOnField(props: {
  disabled?: boolean;
  value?: string;
  onChange?: (day: string) => void;
}) {
  return (
    <DateField
      name="paidOn"
      type="date"
      aria-label={say("paidOn")}
      fieldSize="sm"
      max={baghdadToday()}
      value={props.value}
      defaultValue={props.value === undefined ? baghdadToday() : undefined}
      onChange={(event) => props.onChange?.(event.target.value)}
      disabled={props.disabled}
    />
  );
}

/** One form, one payment: its id lasts until a field changes or the payment is written. */
export function PaymentForm({
  testId,
  className,
  onSend,
  children,
}: {
  testId: string;
  className?: string;
  /** Resolves true once it is written; the form is then empty and ready for another. */
  onSend: (fields: FormData, requestId: string) => Promise<boolean>;
  children: ReactNode;
}) {
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const renew = () => setRequestId(crypto.randomUUID());
  return (
    <form
      data-testid={testId}
      className={className}
      onChange={renew}
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        if (!(await onSend(new FormData(form), requestId))) return;
        form.reset();
        renew();
      }}
    >
      {children}
    </form>
  );
}

function AccountPaymentFields({ busy, balanceIqd }: { busy: boolean; balanceIqd: number }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SelectField
        name="direction"
        aria-label={say("direction")}
        fieldSize="sm"
        className="w-auto font-semibold"
        defaultValue={balanceIqd > 0 ? "to_merchant" : "from_merchant"}
        disabled={busy}
      >
        <option value="from_merchant">{say("fromMerchant")}</option>
        <option value="to_merchant">{say("toMerchant")}</option>
      </SelectField>
      <NumberField
        name="amount"
        inputMode="numeric"
        min={1}
        step={1}
        required
        aria-label={say("amountLabel")}
        placeholder={say("amountLabel")}
        fieldSize="sm"
        className="w-32"
        disabled={busy}
      />
      <PaymentMethodField disabled={busy} />
      <PaidOnField disabled={busy} />
      <TextField
        name="reference"
        maxLength={120}
        aria-label={say("referenceLabel")}
        placeholder={say("referenceLabel")}
        fieldSize="sm"
        className="w-40"
        disabled={busy}
      />
      <TextField
        name="note"
        maxLength={300}
        aria-label={say("noteLabel")}
        placeholder={say("noteLabel")}
        fieldSize="sm"
        className="w-40"
        disabled={busy}
      />
      <Button type="submit" size="sm" disabled={busy} data-testid="account-payment-save">
        {say("recordButton")}
      </Button>
    </div>
  );
}

export function RecordPayment({
  merchantId,
  balanceIqd,
  onRecorded,
}: {
  merchantId: string;
  /** Who pays by default: below zero the merchant owes. */
  balanceIqd: number;
  onRecorded: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function send(fields: FormData, requestId: string) {
    const text = (name: string) => String(fields.get(name) ?? "").trim();
    const amountIqd = Number(text("amount"));
    setBusy(true);
    try {
      await dashboardApi(`/api/platform/finance/payments/${merchantId}`, {
        method: "POST",
        body: JSON.stringify({
          requestId,
          direction: text("direction"),
          amountIqd,
          method: text("method"),
          paidAt: paidAtOf(text("paidOn")),
          reference: text("reference") || undefined,
          note: text("note") || undefined,
        }),
      });
      setFailure(null);
      onRecorded(say("recorded", { amount: numberFormat.format(amountIqd) }));
      return true;
    } catch (error) {
      setFailure(failureText(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <PaymentForm testId="account-payment-form" onSend={send} className="space-y-2">
      <Notice tone="danger">{failure}</Notice>
      <AccountPaymentFields busy={busy} balanceIqd={balanceIqd} />
    </PaymentForm>
  );
}
