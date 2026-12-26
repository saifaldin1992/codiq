/** ق-533 — one size's stock: the number on hand is typed over, the rest follows it. */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Cell, Row } from "@/components/ui/row-table";
import { t } from "@/i18n";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import { num } from "@/lib/locale";
import { wholeNumber } from "@/lib/whole-number";
import type { StockLine } from "@shared/merchant/stock-line";

/** After a try: whether it was saved, then the lines are read again. */
type Settle = (saved: boolean) => Promise<void>;

/** What is typed in one line, and saving it over the number the screen showed. */
function useOnHand(base: string, line: StockLine, onSaved: Settle) {
  const [typed, setTyped] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    const stockQuantity = wholeNumber(typed ?? "");
    if (stockQuantity === null) return setFailure(t("stock.bad"));
    setBusy(true);
    setFailure(null);
    let saved = false;
    try {
      const { productId, variantId, stockQuantity: expectedStockQuantity } = line;
      const url = `${base}/catalog/products/${productId}/variants/${variantId}/inventory`;
      await dashboardApi(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ stockQuantity, expectedStockQuantity, reason: "stock_table" }),
      });
      saved = true;
    } catch (error) {
      setFailure(failureText(error));
    }
    // Refused or not, the line shows the number that stands; what was typed stays in its box.
    await onSaved(saved);
    if (saved) setTyped(null);
    setBusy(false);
  }
  const changed = typed !== null && wholeNumber(typed) !== line.stockQuantity;
  return { shown: typed ?? String(line.stockQuantity), setTyped, changed, failure, busy, save };
}

function OnHand({ line, box }: { line: StockLine; box: ReturnType<typeof useOnHand> }) {
  const name = [line.name, line.option].filter(Boolean).join(" ");
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void box.save();
      }}
    >
      <TextField
        fieldSize="sm"
        className="w-20"
        inputMode="numeric"
        autoComplete="off"
        aria-label={t("stock.boxOf", { name })}
        value={box.shown}
        onChange={(event) => box.setTyped(event.target.value)}
      />
      {box.changed ? (
        <Button type="submit" size="sm" disabled={box.busy}>
          {t("stock.save")}
        </Button>
      ) : null}
    </form>
  );
}

const tone = (available: number) => {
  if (available <= 0) return "text-codiq-danger";
  return available <= 3 ? "text-codiq-warning" : "text-codiq-text";
};

export function LineRow(props: { base: string; line: StockLine; onSaved: Settle }) {
  const { line } = props;
  const box = useOnHand(props.base, line, props.onSaved);
  return (
    <Row data-testid={`stock-line-${line.sku}`}>
      <Cell className="min-w-0 basis-full md:basis-auto">
        <span className="block font-bold text-codiq-text">{line.name}</span>
        <span className="text-xs text-codiq-text-muted">{line.option ?? t("stock.oneKind")}</span>
        <Notice tone="danger" size="sm" className="mt-2">
          {box.failure}
        </Notice>
      </Cell>
      <Cell label={t("stock.onHand")}>
        {line.byCodes ? (
          <>
            {num(line.stockQuantity)}{" "}
            <span className="text-xs text-codiq-text-muted">{t("stock.byCodes")}</span>
          </>
        ) : (
          <OnHand line={line} box={box} />
        )}
      </Cell>
      <Cell label={t("stock.reserved")}>{num(line.reserved)}</Cell>
      <Cell label={t("stock.available")} className={`font-bold ${tone(line.available)}`}>
        {num(line.available)}
      </Cell>
    </Row>
  );
}
