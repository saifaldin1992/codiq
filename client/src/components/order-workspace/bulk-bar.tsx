/**
 * What the merchant does with the orders he ticked: move them together, or print their papers.
 * ق-472: it shows once something is ticked, and stays in sight while he ticks further down.
 */
import { useState } from "react";
import { ListChecks, LoaderCircle, Printer } from "lucide-react";
import { type PrintKind, OrderPrintSheet } from "@/components/OrderPrintSheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { numberFormat } from "@/lib/locale";
import { useMay } from "@/lib/may";
import { BulkStatusSelect } from "./bulk-status-select";
import { BULK_ORDER_LIMIT, bulkFailureLabels, type BulkSummary } from "./shared";
import type { Bulk } from "./use-bulk";

const PAPERS: PrintKind[] = ["label", "invoice", "picking"];

export function BulkBar({ bulk, storeSlug }: { bulk: Bulk; storeSlug: string }) {
  if (!bulk.chosen.length && !bulk.summary) return null;
  return (
    <Card
      look="sm"
      data-testid="orders-bulk-bar"
      className={bulk.chosen.length ? "sticky top-2 z-20 shadow-lg" : undefined}
    >
      {bulk.chosen.length ? <Actions bulk={bulk} storeSlug={storeSlug} /> : null}
      {bulk.summary ? <Outcome summary={bulk.summary} /> : null}
    </Card>
  );
}

function Actions({ bulk, storeSlug }: { bulk: Bulk; storeSlug: string }) {
  const Running = bulk.busy ? LoaderCircle : ListChecks;
  const mayMove = useMay()("orders.update");
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Badge data-testid="orders-bulk-count" tone="accent">
          {t("orders.bulk.count", { count: numberFormat.format(bulk.chosen.length) })}
        </Badge>
        {mayMove ? (
          <>
            <BulkStatusSelect value={bulk.bulkStatus} onChange={bulk.setBulkStatus} />
            <Button
              type="button"
              size="sm"
              data-testid="orders-bulk-run"
              disabled={!bulk.ready}
              onClick={() => void bulk.request()}
            >
              <Running className={bulk.busy ? "animate-spin" : undefined} />
              {t("orders.bulk.run")}
            </Button>
          </>
        ) : null}
        <Papers bulk={bulk} storeSlug={storeSlug} />
        <Button type="button" size="sm" variant="ghost" onClick={bulk.clear}>
          {t("orders.bulk.none")}
        </Button>
      </div>
      {bulk.over ? (
        <p className="mt-2 text-[11px] font-bold text-codiq-danger">
          {t("orders.bulk.limit", { count: numberFormat.format(BULK_ORDER_LIMIT) })}
        </p>
      ) : mayMove ? (
        <p className="mt-2 hidden text-[11px] leading-5 text-codiq-text-muted sm:block">
          {t("orders.bulk.each")}
        </p>
      ) : null}
    </>
  );
}

/** MD-2: the same ticked orders, on paper. */
function Papers({ bulk, storeSlug }: { bulk: Bulk; storeSlug: string }) {
  const [kind, setKind] = useState<PrintKind | null>(null);
  return (
    <>
      {PAPERS.map((paper) => (
        <Button
          key={paper}
          type="button"
          size="sm"
          variant="outline"
          data-testid={`orders-print-${paper}`}
          disabled={bulk.over}
          onClick={() => setKind(paper)}
        >
          <Printer />
          {t(`orders.bulk.${paper}` as "orders.bulk.label")}
        </Button>
      ))}
      {kind ? (
        <OrderPrintSheet
          storeSlug={storeSlug}
          orderIds={bulk.chosen}
          kind={kind}
          onClose={() => setKind(null)}
        />
      ) : null}
    </>
  );
}

function Outcome({ summary }: { summary: BulkSummary }) {
  const said = {
    moved: numberFormat.format(summary.succeeded),
    failed: numberFormat.format(summary.failed),
    asked: numberFormat.format(summary.requested),
  };
  return (
    <div
      data-testid="orders-bulk-summary"
      className="mt-2 text-xs leading-6 text-codiq-text-secondary"
    >
      <p className="font-bold">{t("orders.bulk.done", said)}</p>
      <ul className="space-y-1">
        {summary.results
          .filter((result) => !result.ok)
          .map((result) => (
            <li key={result.orderId} className="text-codiq-danger-hover">
              {result.orderNumber ?? result.orderId} —{" "}
              {bulkFailureLabels[result.code] ?? result.message ?? result.code}
            </li>
          ))}
      </ul>
    </div>
  );
}
