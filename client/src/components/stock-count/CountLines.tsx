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
/** A number on its way to the server; answers whether it is kept there. */
export type Saving = (save: Promise<boolean>) => void;

function useCounted(url: string, line: CountLine, onCounted: Told) {
  const [typed, setTyped] = useState(line.counted === null ? "" : String(line.counted));
  const [kept, setKept] = useState(line.counted);
  const [state, setState] = useState<{ failure?: string; said?: boolean }>({});
  async function keep() {
    const counted = typed.trim() ? wholeNumber(typed) : null;
    const bad = typed.trim() !== "" && counted === null;
    if (bad || counted === kept) {
      setState(bad ? { failure: t("shelf.bad") } : { said: counted !== null });
      return !bad;
    }
    try {
      const { count } = await dashboardApi<{ count: StockCountView }>(url, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ counted }),
      });
      setKept(counted);
      setState({ said: counted !== null });
      onCounted(count);
      return true;
    } catch (error) {
      setState({ failure: failureText(error) });
      return false;
    }
  }
  const type = (text: string) => {
    setTyped(text);
    setState({});
  };
  return { typed, type, keep, ...state };
}

type Heard = { onCounted: Told; onSaving: Saving };
type LineProps = Heard & { url: string; line: CountLine; focus: boolean };

function Line(props: LineProps) {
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
            onBlur={() => props.onSaving(box.keep())}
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

type Asked = Heard & { urls: CountUrls; query: string; left: boolean; scanned: boolean };

export function CountLines({ urls, query, left, scanned, ...heard }: Asked) {
  const asked = new URLSearchParams({ limit: "50", left: String(left) });
  if (query) asked.set("q", query);
  const table = usePagedRows<CountLine>(urls.lines(asked), "lines");
  if (table.failure && !table.rows)
    return <NotRead why={table.failure} onRetry={() => void table.reload()} />;
  if (!table.rows) return <LoadingLine />;
  const nothing = left && !query ? "shelf.noneLeft" : "shelf.none";
  if (!table.rows.length) return <p className="text-sm text-codiq-text-muted">{t(nothing)}</p>;
  const row = (line: CountLine): ComponentProps<typeof Line> => ({
    ...{ ...heard, line, focus: scanned && table.rows?.length === 1 },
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
