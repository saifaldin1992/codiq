/** ق-534 — the lines that differ: what Codiq held, what he counted, and why. */
import { type ReactNode, useState } from "react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { Badge } from "@/components/ui/badge";
import { SelectField } from "@/components/ui/field";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { usePagedRows } from "@/hooks/usePagedRows";
import { t } from "@/i18n";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import { num } from "@/lib/locale";
import {
  COUNT_REASONS,
  type CountDifference,
  type CountReason,
} from "@shared/merchant/stock-count";
import type { CountUrls } from "./urls";
import { fullName } from "./words";

function Gap({ line, children }: { line: CountDifference; children?: ReactNode }) {
  const gap = line.counted - line.onShelf;
  const said = { onShelf: num(line.onShelf), counted: num(line.counted) };
  return (
    <li className="space-y-2 py-3" data-testid={`count-gap-${line.sku}`}>
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0">
          <b className="block text-sm text-codiq-text">{fullName(line)}</b>
          <span className="text-xs text-codiq-text-muted">{t("shelf.gap", said)}</span>
        </span>
        <Badge tone={gap < 0 ? "danger" : "success"}>
          {t(gap < 0 ? "shelf.under" : "shelf.over", { pieces: num(Math.abs(gap)) })}
        </Badge>
      </div>
      {children}
    </li>
  );
}

function Why({ url, line }: { url: string; line: CountDifference }) {
  const [reason, setReason] = useState(line.reason);
  const [failure, setFailure] = useState<string | null>(null);
  async function choose(next: CountReason) {
    const before = reason;
    setReason(next);
    setFailure(null);
    try {
      await dashboardApi(url, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: next }),
      });
    } catch (error) {
      setReason(before);
      setFailure(failureText(error));
    }
  }
  return (
    <label className="block space-y-1 text-xs text-codiq-text-muted">
      <span>{t("shelf.why")}</span>
      <SelectField
        fieldSize="sm"
        value={reason}
        onChange={(event) => void choose(event.target.value as CountReason)}
      >
        {COUNT_REASONS.map((one) => (
          <option key={one} value={one}>
            {t(`shelf.why.${one}`)}
          </option>
        ))}
      </SelectField>
      <Notice tone="danger" size="sm">
        {failure}
      </Notice>
    </label>
  );
}

/** `ended`: only the lines that were left as they were, with nothing to choose. */
export function Differences({ urls, ended = false }: { urls: CountUrls; ended?: boolean }) {
  const table = usePagedRows<CountDifference>(urls.differences, "differences");
  if (table.failure && !table.rows)
    return <NotRead why={table.failure} onRetry={() => void table.reload()} />;
  if (!table.rows) return <LoadingLine />;
  const shown = ended ? table.rows.filter((line) => !line.corrected) : table.rows;
  return (
    <>
      <ul className="divide-y divide-codiq-border">
        {shown.map((line) => (
          <Gap key={line.variantId} line={line}>
            {ended ? null : <Why url={urls.reason(line.variantId)} line={line} />}
          </Gap>
        ))}
      </ul>
      <LoadMoreButton cursor={table.cursor} busy={table.busy} onLoad={table.more} />
    </>
  );
}
