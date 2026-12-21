/**
 * ق-179 — block a customer in two taps (with an optional reason that rides the audit event),
 * lift the block in one. Lifted out of the customers directory so the row has room for groups.
 */
import { useState, type ReactNode } from "react";
import { Ban, UserRoundCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";

type Props = {
  storeSlug: string;
  customer: { id: string; isActive: boolean };
  onChanged: (isActive: boolean) => void;
  onError: (message: string) => void;
};

export function CustomerAccess({ storeSlug, customer, onChanged, onError }: Props) {
  const [blocking, setBlocking] = useState(false);
  const [busy, setBusy] = useState(false);

  async function setAccess(isActive: boolean, reason = "") {
    setBusy(true);
    try {
      const store = encodeURIComponent(storeSlug);
      const url = `/api/merchant/stores/${store}/customers/${encodeURIComponent(customer.id)}`;
      const reasonPart = isActive || !reason.trim() ? {} : { reason: reason.trim() };
      await dashboardApi(
        url,
        { method: "PATCH", body: JSON.stringify({ isActive, ...reasonPart }) },
        t("customers.access.failed")
      );
      setBlocking(false);
      onChanged(isActive);
    } catch (error) {
      onError(error instanceof Error ? error.message : t("customers.access.failed"));
    } finally {
      setBusy(false);
    }
  }

  if (!customer.isActive)
    return (
      <AccessButton
        testId="customer-unblock"
        tone="text-codiq-success"
        busy={busy}
        onClick={() => void setAccess(true)}
      >
        <UserRoundCheck className="ml-1 h-3.5 w-3.5" />
        {t("customers.access.unblock")}
      </AccessButton>
    );
  if (!blocking)
    return (
      <AccessButton
        testId="customer-block"
        tone="text-codiq-danger"
        busy={busy}
        onClick={() => setBlocking(true)}
      >
        <Ban className="ml-1 h-3.5 w-3.5" />
        {t("customers.access.block")}
      </AccessButton>
    );
  return (
    <ReasonForm
      busy={busy}
      onConfirm={(reason) => void setAccess(false, reason)}
      onCancel={() => setBlocking(false)}
    />
  );
}

type FormProps = { busy: boolean; onConfirm: (reason: string) => void; onCancel: () => void };

function ReasonForm({ busy, onConfirm, onCancel }: FormProps) {
  const [reason, setReason] = useState("");
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <input
        value={reason}
        onChange={(event) => setReason(event.target.value.slice(0, 200))}
        placeholder={t("customers.access.reasonHint")}
        aria-label={t("customers.access.reason")}
        className="h-8 w-40 rounded-lg border border-codiq-border bg-codiq-surface px-2 text-[11px] text-codiq-text outline-none focus:border-codiq-accent"
      />
      <Button
        type="button"
        size="sm"
        disabled={busy}
        data-testid="customer-block-confirm"
        onClick={() => onConfirm(reason)}
        className="h-8 rounded-lg bg-codiq-danger px-2.5 text-[11px] font-bold text-codiq-on-fill hover:bg-codiq-danger"
      >
        {t("customers.access.confirm")}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={onCancel}
        className="h-8 rounded-lg px-2 text-[11px]"
      >
        {t("customers.access.cancel")}
      </Button>
    </span>
  );
}

type ButtonProps = {
  testId: string;
  tone: string;
  busy: boolean;
  onClick: () => void;
  children: ReactNode;
};

function AccessButton({ testId, tone, busy, onClick, children }: ButtonProps) {
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      disabled={busy}
      data-testid={testId}
      onClick={onClick}
      className={`h-8 rounded-lg px-2.5 text-[11px] font-bold ${tone}`}
    >
      {children}
    </Button>
  );
}
