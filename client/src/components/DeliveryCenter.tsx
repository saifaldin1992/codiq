/**
 * ق-246, ق-408, ق-413 — «نقد التوصيل»: the parcel after the shelf.
 * CODIQ is cash-on-delivery through courier companies. The courier takes the parcel, collects the
 * cash from the shopper, and pays the merchant back later, in a lump, across many orders. This
 * screen is the merchant's side of that envelope: what each company holds for him now, the orders
 * behind it to tick off, and the movement of the parcels in the days he chooses.
 *
 * Manual by design (the precursor of 25أ): the facts are typed by the merchant at the
 * «قيد التوصيل» click and reconciled here by hand. An integration later replaces the source of the
 * numbers, not this screen.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshButton } from "@/components/RefreshButton";
import { SelectField } from "@/components/ui/field";
import { LoadingLine } from "@/components/ui/loading-line";
import { Notice } from "@/components/ui/notice";
import { baghdadToday, dayRange } from "@/lib/baghdad-time";
import { dashboardApi } from "@/lib/dashboard-api";
import { cashText as say } from "@/lib/delivery-cash";
import { numberFormat } from "@/lib/locale";
import { CourierHoldings } from "./delivery/CourierHoldings";
import { CourierMovement, type MovementFilter } from "./delivery/CourierMovement";
import { OutstandingCash } from "./delivery/OutstandingCash";
import type { CashOutcome, DeliveryReport } from "./delivery/types";

const api = <T,>(url: string, init?: RequestInit) => dashboardApi<T>(url, init, say("failed"));

/** Whole Baghdad days (review batch 7, ت-١); null while one of the two is not chosen. */
function movementQuery({ from, to, courier }: MovementFilter) {
  const range = dayRange(from, to);
  if (!range) return null;
  const params = new URLSearchParams(range);
  if (courier) params.set("courier", courier);
  return params.toString();
}

function useDeliveryReport(base: string | null, query: string | null) {
  const [couriers, setCouriers] = useState<string[]>([]);
  const [report, setReport] = useState<DeliveryReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!base || !query) return;
    setLoading(true);
    try {
      const [names, data] = await Promise.all([
        api<{ couriers: string[] }>(`${base}/couriers`),
        api<DeliveryReport>(`${base}/cod-reconciliation?${query}`),
      ]);
      setCouriers(names.couriers);
      setReport(data);
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : say("loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [base, query]);
  useEffect(() => {
    void load();
  }, [load]);
  return { couriers, report, loading, failure, setFailure, load };
}

/** Which company's orders the lists under it show; the amount above is every company's. */
function OneCourier(props: { names: string[]; value: string; onPick: (name: string) => void }) {
  return (
    <label className="block sm:max-w-xs">
      <span className="mb-1.5 block text-xs font-bold text-codiq-text-muted">
        {say("showCourier")}
      </span>
      <SelectField value={props.value} onChange={(event) => props.onPick(event.target.value)}>
        <option value="">{say("allCouriers")}</option>
        {props.names.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </SelectField>
    </label>
  );
}

const MARKED = { received: "markedReceived", refunded: "markedRefunded" } as const;

export function DeliveryCenter({ storeSlug }: { storeSlug?: string }) {
  const base = storeSlug ? `/api/merchant/stores/${encodeURIComponent(storeSlug)}/orders` : null;
  const [filter, setFilter] = useState<MovementFilter>(() => ({
    from: baghdadToday(-7),
    to: baghdadToday(),
    courier: "",
  }));
  const query = useMemo(() => movementQuery(filter), [filter]);
  const { couriers, report, loading, failure, setFailure, load } = useDeliveryReport(base, query);
  const [marking, setMarking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function mark(orderIds: string[], outcome: CashOutcome) {
    setMarking(true);
    try {
      const result = await api<{ requested: number; marked: number }>(`${base}/cod-collected`, {
        method: "POST",
        body: JSON.stringify({ orderIds, outcome }),
      });
      setMessage(
        say(MARKED[outcome], {
          marked: numberFormat.format(result.marked),
          requested: numberFormat.format(result.requested),
        })
      );
      await load();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : say("markFailed"));
    } finally {
      setMarking(false);
    }
  }

  return (
    <section className="space-y-5" data-testid="delivery-center">
      <Notice tone="danger">{failure}</Notice>
      {failure && !report ? <RefreshButton onClick={() => void load()} /> : null}
      <Notice tone="success" testId="delivery-notice">
        {message}
      </Notice>

      {report ? (
        <>
          <CourierHoldings
            rows={report.heldNow}
            totalIqd={report.heldNowIqd}
            onRefresh={() => void load()}
          />
          <OneCourier
            names={couriers}
            value={filter.courier}
            onPick={(courier) => setFilter({ ...filter, courier })}
          />
          <OutstandingCash
            key={report.outstanding.map((row) => row.id).join()}
            rows={report.outstanding}
            total={report.outstandingTotal}
            busy={marking}
            onMark={(orderIds, outcome) => void mark(orderIds, outcome)}
          />
          <CourierMovement
            report={report}
            filter={filter}
            manifestHref={query && `${base}/manifest.csv?${query}`}
            onFilter={setFilter}
          />
        </>
      ) : loading ? (
        <LoadingLine />
      ) : null}
    </section>
  );
}
