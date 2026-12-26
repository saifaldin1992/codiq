/** One queued ticket. */
import { Printer, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";
import type { QueueRecord } from "@/lib/till-queue";
import { failureHint, timeFormat } from "./shared";

type Props = { record: QueueRecord; onRetry: () => void; onPrint: () => void };

export function QueueRow({ record, onRetry, onPrint }: Props) {
  return (
    <li
      data-testid={`till-queue-row-${record.ticketId}`}
      className="rounded-2xl border border-codiq-border px-3 py-2.5"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold tabular-nums text-codiq-text-muted" dir="ltr">
          {timeFormat.format(record.createdAt)}
        </span>
        {record.state === "confirmed" && record.result ? (
          <Badge tone="success" className="tabular-nums" dir="ltr">
            {record.result.orderNumber}
          </Badge>
        ) : record.state === "pending" ? (
          <Badge tone="warning">بانتظار المزامنة</Badge>
        ) : (
          <Badge tone="danger">فشلت</Badge>
        )}
      </div>
      <p className="mb-1.5 text-xs font-semibold leading-5">
        {record.labels.map((entry) => entry.label).join("، ")}
      </p>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold tabular-nums">{iqd(record.totalIqd)}</span>
        {record.receipt && (
          <IconButton
            icon={Printer}
            label={t("till.printAgain")}
            className="ms-auto"
            data-testid={`till-queue-print-${record.ticketId}`}
            onClick={onPrint}
          />
        )}
        {record.state === "failed" && (
          <Button
            variant="outline"
            size="sm"
            data-testid={`till-queue-retry-${record.ticketId}`}
            className="gap-1.5 text-xs font-bold"
            onClick={onRetry}
          >
            <RefreshCw className="h-3.5 w-3.5" /> إعادة المحاولة
          </Button>
        )}
      </div>
      {record.state === "failed" && (
        <p className="mt-1.5 text-[11px] font-semibold leading-5 text-codiq-danger">
          {failureHint(record)}
        </p>
      )}
    </li>
  );
}
