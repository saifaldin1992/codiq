/** ق-534 — the lines to count. A number is kept the moment he leaves its box. */
import { type ComponentProps, useState } from "react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { TextField } from "@/components/ui/field";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { usePagedRows } from "@/hooks/usePagedRows";
import { t } from "@/i18n";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import { wholeNumber } from "@/lib/whole-number";
import type { CountLine, StockCountView } from "@shared/merchant/stock-count";
import type { CountUrls } from "./urls";
import { fullName } from "./words";

type Told = (count: StockCountView) => void;

function useCounted(url: string, line: CountLine, onCounted: Told) {
  const [typed, setTyped] = useState(line.counted === null ? "" : String(line.counted));
  const [kept, setKept] = useState(line.counted);
  const [state, setState] = useState<{ failure?: string; said?: boolean }>({});
  async function keep() {
    const counted = typed.trim() ? wholeNumber(typed) : null;
    if (typed.trim() && counted === null) return setState({ failure: t("shelf.bad") });
    if (counted === kept) return setState({ said: counted !== null });
    try {
      const { count } = await dashboardApi<{ count: StockCountView }>(url, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ counted }),
      });
      setKept(counted);
      setState({ said: counted !== null });
      onCounted(count);
    } catch (error) {
      setState({ failure: failureText(error) });
    }
  }
  const type = (text: string) => {
    setTyped(text);
    setState({});
  };
  return { typed, type, keep, ...state };
}

function Line(props: { url: string; line: CountLine; focus: boolean; onCounted: Told }) {
  const { line } = props;
  const box = useCounted(props.url, line, props.onCounted);
  return (
    <li className="space-y-2 py-3" data-testid={`count-line-${line.sku}`}>
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0">
          <b className="block text-sm text-codiq-text">{line.name}</b>
          <span className="text-xs text-codiq-text-muted">{line.option ?? line.sku}</span>
        </span>
        <label className="shrink-0 text-xs text-codiq-text-muted">
          <span className="flex justify-between gap-2">
            {t("shelf.counted")}
            <span role="status" className="text-codiq-success">
              {box.said ? t("shelf.kept") : null}
            </span>
          </span>
          <TextField
            className="w-24"
            inputMode="numeric"
            enterKeyHint="done"
            autoComplete="off"
            autoFocus={props.focus}
            aria-label={t("shelf.boxOf", { name: fullName(line) })}
            value={box.typed}
            onChange={(event) => box.type(event.target.value)}
            onBlur={() => void box.keep()}
            onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
          />
        </label>
      </div>
      <Notice tone="danger" size="sm">
        {box.failure}
      </Notice>
    </li>
  );
}

type Asked = { urls: CountUrls; query: string; left: boolean; scanned: boolean; onCounted: Told };

export function CountLines({ urls, query, left, scanned, onCounted }: Asked) {
  const asked = new URLSearchParams({ limit: "50", left: String(left) });
  if (query) asked.set("q", query);
  const table = usePagedRows<CountLine>(urls.lines(asked), "lines");
  if (table.failure && !table.rows)
    return <NotRead why={table.failure} onRetry={() => void table.reload()} />;
  if (!table.rows) return <LoadingLine />;
  const nothing = left && !query ? "shelf.noneLeft" : "shelf.none";
  if (!table.rows.length) return <p className="text-sm text-codiq-text-muted">{t(nothing)}</p>;
  const row = (line: CountLine): ComponentProps<typeof Line> => ({
    ...{ line, onCounted, focus: scanned && table.rows?.length === 1 },
    url: urls.line(line.variantId),
  });
  return (
    <>
      <ul className="divide-y divide-codiq-border">
        {table.rows.map((line) => (
          <Line key={line.variantId} {...row(line)} />
        ))}
      </ul>
      <Notice tone="danger">{table.failure}</Notice>
      <LoadMoreButton cursor={table.cursor} busy={table.busy} onLoad={table.more} />
    </>
  );
}
