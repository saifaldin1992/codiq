/** ق-533 — every size in the store: on hand, reserved, left to sell; searched, and as a file. */
import "@/i18n/for-stock-table";
import { useState } from "react";
import { Link } from "wouter";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChipTabs } from "@/components/ui/chip";
import { TextField } from "@/components/ui/field";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { RowTable } from "@/components/ui/row-table";
import { usePagedRows, useSettled } from "@/hooks/usePagedRows";
import { t } from "@/i18n";
import type { StockLine } from "@shared/merchant/stock-line";
import { LineRow } from "./line";

const SHOWS = ["all", "low", "out"] as const;
type Show = (typeof SHOWS)[number];
const NOTHING = { all: "stock.empty", low: "stock.noLow", out: "stock.noOut" } as const;
const RULES = ["stock.rule.reserved", "stock.rule.floor", "stock.rule.written"] as const;

function Rules({ countPath }: { countPath: string }) {
  return (
    <Card as="section" className="space-y-2">
      <h2 className="font-bold text-codiq-text">{t("stock.rule.title")}</h2>
      <ul className="list-inside list-disc space-y-1 text-sm leading-7 text-codiq-text-secondary">
        {[...RULES, "stock.rule.file" as const].map((rule) => (
          <li key={rule}>{t(rule)}</li>
        ))}
      </ul>
      <Button asChild>
        <Link href={countPath}>{t("stock.count")}</Link>
      </Button>
    </Card>
  );
}

function Lines(props: { base: string; query: string; show: Show }) {
  const { base, query, show } = props;
  const [saved, setSaved] = useState(false);
  const asked = new URLSearchParams({ limit: "50", show, ...(query ? { q: query } : {}) });
  const table = usePagedRows<StockLine>(`${base}/inventory/table?${asked}`, "lines");
  if (table.failure && !table.rows)
    return <NotRead why={table.failure} onRetry={() => void table.reload()} />;
  if (!table.rows) return <LoadingLine />;
  const heads = [t("stock.product"), t("stock.onHand"), t("stock.reserved"), t("stock.available")];
  return (
    <>
      {table.rows.length ? (
        <RowTable heads={heads} testId="stock-table">
          {table.rows.map((line) => (
            <LineRow
              key={line.variantId}
              base={base}
              line={line}
              onSaved={async (stands) => {
                setSaved(stands);
                await table.reload();
              }}
            />
          ))}
        </RowTable>
      ) : (
        <p className="text-sm text-codiq-text-muted">{t(query ? "stock.none" : NOTHING[show])}</p>
      )}
      <Notice tone="success" testId="stock-saved">
        {saved ? t("stock.saved") : null}
      </Notice>
      <Notice tone="danger">{table.failure}</Notice>
      <LoadMoreButton
        cursor={table.cursor}
        busy={table.busy}
        onLoad={table.more}
        testId="stock-more"
      />
    </>
  );
}

export function StockTable(props: { storeSlug: string; countPath: string }) {
  const base = `/api/merchant/stores/${encodeURIComponent(props.storeSlug)}`;
  const [typed, setTyped] = useState("");
  const [show, setShow] = useState<Show>("all");
  const query = useSettled(typed);
  return (
    <div className="space-y-4">
      <p className="text-sm text-codiq-text-secondary">{t("stock.hint")}</p>
      <Card as="section" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <TextField
            className="min-w-0 flex-1"
            aria-label={t("stock.search")}
            placeholder={t("stock.search")}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <Button asChild variant="outline">
            <a href={`${base}/inventory/table.xlsx`} download>
              {t("stock.file")}
            </a>
          </Button>
        </div>
        <div role="group" aria-label={t("stock.show")}>
          <ChipTabs
            entries={SHOWS.map((id) => ({ id, label: t(`stock.show.${id}`) }))}
            chosen={show}
            onChoose={setShow}
            testId="stock-show"
          />
        </div>
        <Lines key={`${show} ${query}`} base={base} query={query} show={show} />
      </Card>
      <Rules countPath={props.countPath} />
    </div>
  );
}
