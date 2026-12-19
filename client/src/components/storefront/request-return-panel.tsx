/**
 * CD-3: the shopper's return request, on the order he received.
 *
 * Only on a `completed` order — you cannot return what has not arrived; an order still in
 * flight is cancelled instead. The button says «اطلب إرجاعاً», never «أرجِع»: pressing it asks
 * the merchant, it does not return anything. ق-315: he says first whether he wants the piece
 * exchanged or his money back.
 */
import { useState } from "react";
import { Link } from "wouter";
import { RotateCcw } from "lucide-react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { ReturnKindPicker, type ReturnKind } from "@/components/returns/ReturnKindPicker";
import { errorMessage, storefrontApi } from "@/lib/storefront-api";

const SENT = "rounded-2xl bg-codiq-success-soft px-4 py-3 text-sm font-semibold text-codiq-success";
const REASON_BOX = [
  "mt-1 w-full rounded-xl border border-codiq-warning-border bg-codiq-surface",
  "px-3 py-2 text-sm outline-none focus:border-codiq-warning",
].join(" ");

function useReturnRequest(slug: string, orderId: string) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  async function submit(body: { reason: string; kind: ReturnKind }) {
    setBusy(true);
    setError(null);
    try {
      await storefrontApi.requestReturn(slug, orderId, body);
      setDone(true);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, done, submit };
}

function ReturnForm(props: {
  reason: string;
  setReason: (value: string) => void;
  kind: ReturnKind;
  setKind: (kind: ReturnKind) => void;
  busy: boolean;
  error: string | null;
  onSend: () => void;
  onClose: () => void;
}) {
  const { reason, setReason, kind, setKind, busy, error } = props;
  return (
    <section
      data-testid="request-return-panel"
      className="rounded-[26px] border border-codiq-warning-border bg-codiq-surface p-5"
    >
      <h2 className="font-black text-codiq-warning">{t("returns.title")}</h2>
      <p className="mt-1 text-xs leading-6 text-codiq-warning">{t("returns.notInstant")}</p>
      <div className="mt-4">
        <ReturnKindPicker value={kind} onChange={setKind} name="storefront-return-kind" />
      </div>
      <label htmlFor="return-reason" className="mt-4 block text-xs font-bold text-codiq-warning">
        {t("returns.reasonLabel")}
      </label>
      <textarea
        id="return-reason"
        data-testid="return-reason"
        value={reason}
        maxLength={1000}
        rows={3}
        onChange={(event) => setReason(event.target.value)}
        placeholder={t("returns.reasonPlaceholder")}
        className={REASON_BOX}
      />
      <div className="mt-3 flex gap-2">
        <Button
          type="button"
          disabled={busy || !reason.trim()}
          data-testid="request-return-confirm"
          onClick={props.onSend}
          className="rounded-xl bg-codiq-warning hover:opacity-90"
        >
          {t("returns.send")}
        </Button>
        <Button type="button" variant="ghost" onClick={props.onClose} className="rounded-xl">
          {t("returns.cancel")}
        </Button>
      </div>
      {error ? (
        <p
          role="alert"
          data-testid="request-return-error"
          className="mt-3 text-xs font-bold text-codiq-danger-hover"
        >
          {error}
        </p>
      ) : null}
    </section>
  );
}

export function RequestReturnPanel({
  slug,
  order,
}: {
  slug: string;
  order: { id: string; status: string };
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [kind, setKind] = useState<ReturnKind>("refund");
  const { busy, error, done, submit } = useReturnRequest(slug, order.id);
  if (order.status !== "completed") return null;
  if (done)
    return (
      <p className={SENT}>
        {t("returns.sent")}{" "}
        <Link href={`/store/${slug}/account/returns`} className="underline">
          {t("returns.myReturns")}
        </Link>
        .
      </p>
    );
  if (!open)
    return (
      <Button
        type="button"
        variant="outline"
        data-testid="request-return-open"
        onClick={() => setOpen(true)}
        className="rounded-xl"
      >
        <RotateCcw className="ml-1 h-4 w-4" /> {t("returns.open")}
      </Button>
    );
  return (
    <ReturnForm
      reason={reason}
      setReason={setReason}
      kind={kind}
      setKind={setKind}
      busy={busy}
      error={error}
      onSend={() => void submit({ reason: reason.trim(), kind })}
      onClose={() => setOpen(false)}
    />
  );
}
