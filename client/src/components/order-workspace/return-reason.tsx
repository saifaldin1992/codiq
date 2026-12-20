/**
 * ق-365 — «نقل إلى مُرجَع» asks why first: a reason from the list for the stage the order is at
 * (at the door, or after the hand-over), never a typed note. The server refuses a return without
 * one (RETURN_REASON_REQUIRED); this is the screen asking before it does.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { arOrderReturns as words } from "@/i18n/ar-order-returns";
import { returnReasonsFrom, type ReturnReason } from "@shared/orders/return-reasons";

export function ReturnButton({
  from,
  busy,
  label,
  onReturn,
}: {
  from: string;
  busy: boolean;
  label: string;
  onReturn: (reason: ReturnReason) => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReturnReason | "">("");
  const danger = "rounded-xl bg-codiq-danger hover:bg-codiq-danger-hover";
  if (!open)
    return (
      <Button type="button" disabled={busy} onClick={() => setOpen(true)} className={danger}>
        {words.moveTo.replace("{label}", label)}
      </Button>
    );
  return (
    <div
      data-testid="return-reason"
      className="w-full space-y-2 rounded-2xl border border-codiq-danger/30 bg-codiq-danger-soft p-3"
    >
      <label className="block">
        <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">
          {words.reasonLabel}
        </span>
        <select
          data-testid="return-reason-select"
          value={reason}
          onChange={(event) => setReason(event.target.value as ReturnReason)}
          className="w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2.5 text-sm text-codiq-text"
        >
          <option value="">{words.reasonPick}</option>
          {returnReasonsFrom(from).map((code) => (
            <option key={code} value={code}>
              {words.reasons[code]}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs leading-6 text-codiq-text-muted">{words.reasonHint}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          data-testid="return-reason-confirm"
          disabled={busy || !reason}
          onClick={() => reason && onReturn(reason)}
          className={danger}
        >
          {words.confirmReturn}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setOpen(false)}
          className="rounded-xl"
        >
          {words.cancel}
        </Button>
      </div>
    </div>
  );
}
