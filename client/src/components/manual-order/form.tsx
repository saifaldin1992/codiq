/**
 * Ideas study ج-1 — the merchant writes down an order: a customer rang, wrote on WhatsApp, or
 * stood at the counter and wants it delivered. The owner's decisions of 2026-12-14: the order
 * lands on the store's customer with that phone; it may be entered on vacation; money already
 * received is recorded with its method; a discount per line, and the delivery fee from the
 * table unless he types another. The server (modules/manual-orders) decides every figure again.
 */
import { useEffect, useMemo, useState } from "react";
import { t } from "@/i18n";
import { DashboardApiError, dashboardApi } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";
import { detailPath } from "../order-workspace/shared";
import { LinePicker, LinesEditor } from "./lines";
import { bodyOf, emptyDraft, totalsOf, withVariant, type Draft } from "./model";
import { CustomerSection, DeliverySection, PaymentSection, Summary } from "./sections";
import { ManualOrderReliability } from "@/components/reliability/ManualOrderReliability";

type Refusal = { variantId: string; reason: string; available?: number };

function refusalText(line: Refusal, preorder: boolean) {
  if (preorder) return t("manualOrder.refused.preorder", { available: line.available ?? 0 });
  if (line.reason === "insufficient_stock")
    return t("manualOrder.refused.stock", { available: line.available ?? 0 });
  if (line.reason === "discount_over_price") return t("manualOrder.refused.discount");
  return t("manualOrder.refused.unavailable");
}

/** The table's fee per governorate — read when he may read it; otherwise the server decides. */
function useTableFees(storeSlug: string) {
  const [fees, setFees] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/delivery-rates`;
    dashboardApi<{ rates: Array<{ governorate: string; amountIqd: number; isEnabled: boolean }> }>(
      url
    )
      .then((answer) =>
        setFees(
          Object.fromEntries(
            answer.rates
              .filter((rate) => rate.isEnabled)
              .map((rate) => [rate.governorate, rate.amountIqd])
          )
        )
      )
      .catch(() => setFees(null));
  }, [storeSlug]);
  return fees;
}

function useManualOrder(storeSlug: string, navigate: (path: string) => void) {
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  // One key per draft: a second click on «save» is the same order, not a second one.
  const [key] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [refused, setRefused] = useState<Record<string, string>>({});
  // ق-319: the pre-order cap refused it — he may take it past the cap, on purpose, once told.
  const [overCap, setOverCap] = useState(false);
  const edit = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));
  async function submit(overPreorderCap = false) {
    setBusy(true);
    setFailure(null);
    setRefused({});
    setOverCap(false);
    try {
      const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/manual-orders`;
      const answer = await dashboardApi<{ order: { id: string; orderNumber: string } }>(url, {
        method: "POST",
        body: JSON.stringify({ ...bodyOf(draft, key), overPreorderCap }),
      });
      notifyDone(t("manualOrder.created", { number: answer.order.orderNumber }));
      navigate(detailPath({ kind: "merchant", storeSlug }, answer.order.id));
    } catch (error) {
      const lines = error instanceof DashboardApiError ? error.details.lines : undefined;
      const capped = error instanceof DashboardApiError && error.code === "PREORDER_CAP_REACHED";
      setOverCap(capped);
      if (Array.isArray(lines))
        setRefused(
          Object.fromEntries(
            (lines as Refusal[]).map((line) => [line.variantId, refusalText(line, capped)])
          )
        );
      setFailure(error instanceof Error ? error.message : t("manualOrder.failed"));
    } finally {
      setBusy(false);
    }
  }
  return { draft, setDraft, edit, busy, failure, refused, overCap, submit };
}

const CARD =
  "space-y-4 rounded-[22px] border border-codiq-surface bg-codiq-surface p-5 " +
  "shadow-[0_12px_32px_rgba(31,55,98,0.05)] sm:p-6";

const SAVE =
  "w-full rounded-xl bg-codiq-accent px-5 py-2.5 text-sm font-bold text-codiq-on-fill " +
  "hover:bg-codiq-accent-hover disabled:opacity-50";

const OVERRIDE =
  "w-full rounded-xl border border-codiq-danger px-4 py-2 text-sm font-bold " +
  "text-codiq-danger disabled:opacity-50";

function OverCap({ busy, onOverride }: { busy: boolean; onOverride: () => void }) {
  return (
    <div
      data-testid="manual-order-over-cap"
      className="space-y-2 rounded-xl bg-codiq-surface-sunken p-3"
    >
      <p className="text-xs leading-6 text-codiq-text-secondary">{t("manualOrder.overCap.hint")}</p>
      <button type="button" disabled={busy} onClick={onOverride} className={OVERRIDE}>
        {t("manualOrder.overCap.action")}
      </button>
    </div>
  );
}

function SubmitPanel({
  totals,
  failure,
  busy,
  empty,
  onOverride,
}: {
  totals: ReturnType<typeof totalsOf>;
  failure: string | null;
  busy: boolean;
  empty: boolean;
  onOverride: (() => void) | null;
}) {
  return (
    <aside className={`${CARD} h-fit lg:sticky lg:top-5`}>
      <Summary totals={totals} />
      {failure ? (
        <p role="alert" className="text-sm font-semibold leading-6 text-codiq-danger">
          {failure}
        </p>
      ) : null}
      {onOverride ? <OverCap busy={busy} onOverride={onOverride} /> : null}
      <button
        type="submit"
        data-testid="manual-order-submit"
        disabled={busy || empty}
        className={SAVE}
      >
        {busy ? t("manualOrder.saving") : t("manualOrder.save")}
      </button>
    </aside>
  );
}

export function ManualOrderForm({
  storeSlug,
  navigate,
}: {
  storeSlug: string;
  navigate: (path: string) => void;
}) {
  const { draft, setDraft, edit, busy, failure, refused, overCap, submit } = useManualOrder(
    storeSlug,
    navigate
  );
  const fees = useTableFees(storeSlug);
  const tableFee = fees ? (fees[draft.governorate] ?? null) : null;
  const totals = useMemo(() => totalsOf(draft, tableFee), [draft, tableFee]);
  return (
    <form
      data-testid="manual-order-form"
      className="grid max-w-[1030px] gap-5 lg:grid-cols-[minmax(0,1fr)_300px]"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="space-y-5">
        <section className={CARD}>
          <h2 className="text-lg font-bold text-codiq-text">{t("manualOrder.customer")}</h2>
          <CustomerSection draft={draft} edit={edit} />
          <ManualOrderReliability storeSlug={storeSlug} phone={draft.phone} />
        </section>
        <section className={CARD}>
          <h2 className="text-lg font-bold text-codiq-text">{t("manualOrder.lines")}</h2>
          <LinePicker
            storeSlug={storeSlug}
            onPick={(product, variant) =>
              setDraft((current) => ({
                ...current,
                lines: withVariant(current.lines, product, variant),
              }))
            }
          />
          <LinesEditor lines={draft.lines} refused={refused} onLines={(lines) => edit({ lines })} />
        </section>
        <section className={CARD}>
          <h2 className="text-lg font-bold text-codiq-text">{t("manualOrder.where")}</h2>
          <DeliverySection draft={draft} edit={edit} tableFee={tableFee} />
        </section>
        <section className={CARD}>
          <h2 className="text-lg font-bold text-codiq-text">{t("manualOrder.payment")}</h2>
          <PaymentSection draft={draft} edit={edit} />
        </section>
      </div>
      <SubmitPanel
        totals={totals}
        failure={failure}
        busy={busy}
        empty={!draft.lines.length}
        onOverride={overCap ? () => void submit(true) : null}
      />
    </form>
  );
}
