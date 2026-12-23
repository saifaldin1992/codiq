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
import { RefreshCw, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField } from "@/components/ui/field";
import { LoadingLine } from "@/components/ui/loading-line";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { baghdadToday, dayEndIso, dayStartIso } from "@/lib/baghdad-time";
import { dashboardApi } from "@/lib/dashboard-api";
import { cashText as say } from "@/lib/delivery-cash";
import { numberFormat } from "@/lib/locale";
import { CourierHoldings } from "./delivery/CourierHoldings";
import { CourierMovement, type MovementFilter } from "./delivery/CourierMovement";
import { OutstandingCash } from "./delivery/OutstandingCash";
import type { CashOutcome, DeliveryReport } from "./delivery/types";

const api = <T,>(url: string, init?: RequestInit) => dashboardApi<T>(url, init, say("failed"));

/** Whole Baghdad days (review batch 7, ت-١); the server takes instants. */
function movementQuery({ from, to, courier }: MovementFilter) {
  const params = new URLSearchParams({ from: dayStartIso(from), to: dayEndIso(to) });
  if (courier) params.set("courier", courier);
  return params.toString();
}

function useDeliveryReport(base: string | null, query: string) {
  const [couriers, setCouriers] = useState<string[]>([]);
  const [report, setReport] = useState<DeliveryReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!base) return;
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
      <Card look="xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-codiq-text">
              <Truck className="h-5 w-5 text-codiq-accent" />
              {t("shell.deliveryCash")}
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-codiq-text-muted">{say("intro")}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw className={`ml-1 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            {say("refresh")}
          </Button>
        </div>
        <label className="mt-4 block sm:max-w-xs">
          <span className="mb-1.5 block text-xs font-bold text-codiq-text-muted">
            {say("showCourier")}
          </span>
          <SelectField
            value={filter.courier}
            onChange={(event) => setFilter({ ...filter, courier: event.target.value })}
          >
            <option value="">{say("allCouriers")}</option>
            {couriers.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </SelectField>
        </label>
        {failure ? (
          <Notice tone="danger" className="mt-4">
            {failure}
          </Notice>
        ) : null}
        {message ? (
          <Notice tone="success" className="mt-4" testId="delivery-notice">
            {message}
          </Notice>
        ) : null}
      </Card>

      {report ? (
        <>
          <CourierHoldings rows={report.heldNow} totalIqd={report.heldNowIqd} />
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
            manifestHref={`${base}/manifest.csv?${query}`}
            onFilter={setFilter}
          />
        </>
      ) : loading ? (
        <LoadingLine />
      ) : null}
    </section>
  );
}
