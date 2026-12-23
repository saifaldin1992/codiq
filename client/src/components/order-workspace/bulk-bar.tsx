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
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { t } from "@/i18n";
import { numberFormat } from "@/lib/locale";
import { BulkStatusSelect } from "./bulk-status-select";
import { BULK_ORDER_LIMIT, bulkFailureLabels, statuses, type BulkSummary } from "./shared";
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
      <AskFirst bulk={bulk} />
    </Card>
  );
}

function Actions({ bulk, storeSlug }: { bulk: Bulk; storeSlug: string }) {
  const Running = bulk.busy ? LoaderCircle : ListChecks;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Badge data-testid="orders-bulk-count" tone="accent">
          {t("orders.bulk.count", { count: numberFormat.format(bulk.chosen.length) })}
        </Badge>
        <BulkStatusSelect value={bulk.bulkStatus} onChange={bulk.setBulkStatus} />
        <Button
          type="button"
          size="sm"
          data-testid="orders-bulk-run"
          disabled={!bulk.ready}
          onClick={bulk.request}
        >
          <Running className={bulk.busy ? "animate-spin" : undefined} />
          {t("orders.bulk.run")}
        </Button>
        <Papers bulk={bulk} storeSlug={storeSlug} />
        <Button type="button" size="sm" variant="ghost" onClick={bulk.clear}>
          {t("orders.bulk.none")}
        </Button>
      </div>
      {bulk.over ? (
        <p className="mt-2 text-[11px] font-bold text-codiq-danger">
          {t("orders.bulk.limit", { count: numberFormat.format(BULK_ORDER_LIMIT) })}
        </p>
      ) : (
        <p className="mt-2 hidden text-[11px] leading-5 text-codiq-text-muted sm:block">
          {t("orders.bulk.each")}
        </p>
      )}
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

/** Rendered only for a target there is no way back from; it says how many orders it closes. */
function AskFirst({ bulk }: { bulk: Bulk }) {
  const { confirming, back, run } = bulk.asking;
  return (
    <Dialog open={confirming !== null} onOpenChange={(open) => (open ? undefined : back())}>
      <DialogContent className="sm:max-w-md" data-testid="orders-bulk-confirm">
        <DialogTitle className="text-base font-bold text-codiq-danger-hover">
          {t("orders.bulk.confirmTitle")}
        </DialogTitle>
        {confirming ? (
          <DialogDescription className="text-sm leading-7 text-codiq-text-secondary">
            {t("orders.bulk.confirm.before")}{" "}
            <span
              data-testid="orders-bulk-confirm-count"
              className="font-bold text-codiq-danger-hover"
            >
              {numberFormat.format(bulk.chosen.length)}
            </span>{" "}
            {t("orders.bulk.confirm.after", { status: statuses[confirming].label })}{" "}
            {t("orders.bulk.terminal")}
          </DialogDescription>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid="orders-bulk-confirm-cancel"
            onClick={back}
          >
            {t("orders.bulk.back")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            data-testid="orders-bulk-confirm-run"
            disabled={bulk.busy}
            onClick={run}
          >
            {t("orders.bulk.confirmRun")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
