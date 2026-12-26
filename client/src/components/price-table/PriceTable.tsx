/** ق-532 — the products in a table: what each costs, sells at and earns; many change at once. */
import "@/i18n/for-price-table";
import { useState } from "react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { usePagedRows, useSettled } from "@/hooks/usePagedRows";
import { t } from "@/i18n";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import { useMay } from "@/lib/may";
import { PriceChange } from "./change";
import { countedProducts, type PriceRow, type ProductStep, walkBack } from "./plan";
import { PriceRows } from "./rows";

type Done = { said: string; back: ProductStep[] | null };

/** The table's rows, those picked, and sending a change and its way back. */
function usePriceTable(base: string) {
  const [typed, setTyped] = useState("");
  const query = useSettled(typed);
  const table = usePagedRows<PriceRow>(
    `${base}/price-table?limit=50${query ? `&q=${encodeURIComponent(query)}` : ""}`,
    "products"
  );
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [done, setDone] = useState<Done | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const rows = table.rows ?? [];
  const chosen = rows.filter((row) => picked.has(row.id));

  async function send(steps: ProductStep[], after: Done) {
    setSending(true);
    setRefusal(null);
    try {
      await dashboardApi(`${base}/prices`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ products: steps }),
      });
      setDone(after);
      setPicked(new Set());
    } catch (error) {
      setRefusal(failureText(error));
    }
    await table.reload();
    setSending(false);
  }
  const pick = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
    setDone(null);
  };
  const every = rows.length > 0 && chosen.length === rows.length;
  return {
    ...{ table, rows, typed, setTyped, picked, chosen, pick, every, done, refusal, sending, query },
    pickAll: () => {
      setPicked(every ? new Set() : new Set(rows.map((row) => row.id)));
      setDone(null);
    },
    apply: (steps: ProductStep[]) =>
      void send(steps, {
        said: t("prices.done", { products: countedProducts(steps.length) }),
        back: walkBack(steps, chosen),
      }),
    undo: (steps: ProductStep[]) => void send(steps, { said: t("prices.undone"), back: null }),
  };
}

function After({ view }: { view: ReturnType<typeof usePriceTable> }) {
  const { done, chosen, sending } = view;
  if (chosen.length) return <PriceChange rows={chosen} busy={sending} onApply={view.apply} />;
  if (!done) return <p className="text-sm text-codiq-text-muted">{t("prices.pickHint")}</p>;
  const { back } = done;
  return (
    <Notice tone="success" testId="price-done">
      <span className="flex flex-wrap items-center justify-between gap-3">
        {done.said}
        {back ? (
          <Button variant="outline" size="sm" disabled={sending} onClick={() => view.undo(back)}>
            {t("prices.undo")}
          </Button>
        ) : null}
      </span>
    </Notice>
  );
}

export function PriceTable({ storeSlug }: { storeSlug: string }) {
  const base = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/catalog`;
  const view = usePriceTable(base);
  const may = useMay();
  const mayChange = may("catalog.products.update");
  const withCosts = may("catalog.costs.manage");
  const { table, rows } = view;
  if (table.failure && !table.rows)
    return <NotRead why={table.failure} onRetry={() => void table.reload()} />;
  return (
    <div className="space-y-4">
      <p className="text-sm text-codiq-text-secondary">
        {t(withCosts ? "prices.hintProfit" : "prices.hint")}
      </p>
      <Card as="section" className="space-y-3">
        <TextField
          aria-label={t("prices.search")}
          placeholder={t("prices.search")}
          value={view.typed}
          onChange={(event) => view.setTyped(event.target.value)}
        />
        {mayChange && rows.length ? (
          <label className="flex items-center gap-2 text-sm font-bold text-codiq-text">
            <input
              type="checkbox"
              checked={view.every}
              onChange={view.pickAll}
              className="h-5 w-5 accent-codiq-accent"
            />
            {t("prices.all")}
          </label>
        ) : null}
        {table.rows === null ? <LoadingLine /> : null}
        {rows.length ? (
          <PriceRows
            rows={rows}
            withCosts={withCosts}
            picked={view.picked}
            onPick={mayChange ? view.pick : undefined}
          />
        ) : null}
        {table.rows?.length === 0 ? (
          <p className="text-sm text-codiq-text-muted">
            {t(view.query ? "prices.none" : "prices.empty")}
          </p>
        ) : null}
        <LoadMoreButton
          cursor={table.cursor}
          busy={table.busy}
          onLoad={table.more}
          testId="price-more"
        />
      </Card>
      <Notice tone="danger">{view.refusal ?? table.failure}</Notice>
      {mayChange && rows.length ? <After view={view} /> : null}
    </div>
  );
}
