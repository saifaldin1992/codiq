import { useState } from "react";
import { CircleX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { CustomerOrder, errorMessage, storefrontApi } from "@/lib/storefront-api";

/**
 * PG-1: calling off an order the store has not started yet.
 *
 * Two steps on purpose. Cancelling is irreversible and the customer is often on
 * a phone, so the first press only opens the reason box; the confirm button is a
 * separate, deliberate press.
 */
export function CancelOrderSection({
  slug,
  order,
  onCancelled,
}: {
  slug: string;
  order: CustomerOrder;
  onCancelled: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The store commits work the moment it leaves `new`; after that the customer
  // has to talk to the merchant, and the server refuses regardless.
  if (order.status !== "new") return null;
  async function cancel() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await storefrontApi.cancelOrder(slug, order.id, reason.trim() || undefined);
      setOpen(false);
      setReason("");
      await onCancelled();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  if (!open) {
    return (
      <div className="flex justify-center">
        <Button
          type="button"
          variant="outline"
          data-testid="cancel-order-open"
          onClick={() => setOpen(true)}
          className="rounded-xl border-codiq-danger-border font-bold text-codiq-danger-hover hover:bg-codiq-danger-soft"
        >
          <CircleX className="ml-2 h-4 w-4" />
          {t("cancelOrder.title")}
        </Button>
      </div>
    );
  }
  return (
    <CancelPanel
      reason={reason}
      setReason={setReason}
      busy={busy}
      error={error}
      onConfirm={() => void cancel()}
      onBack={() => {
        setOpen(false);
        setError(null);
      }}
    />
  );
}

/** The open panel: why (optional), then a separate, deliberate confirm. */
function CancelPanel({
  reason,
  setReason,
  busy,
  error,
  onConfirm,
  onBack,
}: {
  reason: string;
  setReason: (value: string) => void;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onBack: () => void;
}) {
  return (
    <section
      data-testid="cancel-order-panel"
      className="rounded-[26px] border border-codiq-danger-border bg-codiq-surface p-5 sm:p-6"
    >
      <div className="flex items-center gap-2">
        <CircleX className="h-5 w-5 text-codiq-danger-hover" />
        <h2 className="font-black text-codiq-danger-hover">{t("cancelOrder.title")}</h2>
      </div>
      <p className="mt-2 text-sm leading-6 text-codiq-danger-on-soft">{t("cancelOrder.warning")}</p>
      <label
        htmlFor="cancel-order-reason"
        className="mt-4 block text-xs font-bold text-codiq-danger-on-soft"
      >
        {t("cancelOrder.reason")}
      </label>
      <textarea
        id="cancel-order-reason"
        data-testid="cancel-order-reason"
        value={reason}
        maxLength={500}
        rows={2}
        onChange={(event) => setReason(event.target.value)}
        placeholder={t("cancelOrder.reasonExample")}
        className="mt-2 w-full rounded-2xl border border-codiq-danger-border bg-codiq-surface p-3 text-sm text-codiq-danger-on-soft outline-none focus:border-codiq-danger-border"
      />
      <div className="mt-4 flex flex-wrap gap-3">
        <Button
          type="button"
          disabled={busy}
          data-testid="cancel-order-confirm"
          onClick={onConfirm}
          className="rounded-xl bg-codiq-danger-hover font-black hover:bg-codiq-danger-hover"
        >
          {busy ? t("cancelOrder.busy") : t("cancelOrder.confirm")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onBack}
          className="rounded-xl"
        >
          {t("cancelOrder.back")}
        </Button>
      </div>
      {error ? (
        <p
          role="alert"
          data-testid="cancel-order-error"
          className="mt-3 text-xs font-bold text-codiq-danger-hover"
        >
          {error}
        </p>
      ) : null}
    </section>
  );
}
