/**
 * Ideas study ج-1 — the manual order's lines: the catalog's own search to add a product (or one of
 * its variants), then a quantity and a discount per line (decision 4: up to the line's price).
 */
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { t } from "@/i18n";
import { numberFormat as money } from "@/lib/locale";
import { Notice } from "@/components/ui/notice";
import { useProductSearch, type Product, type Variant } from "../order-workspace/product-filter";
import { lineName } from "@/lib/line-name";
import { livePriceIqd } from "@shared/merchant/live-price";
import { optionName } from "@shared/orders/option-name";
import { type Line, linePrice } from "./model";
import { TextField } from "@/components/ui/field";
import { NumberField } from "@/components/ui/number-field";
import { Button } from "@/components/ui/button";

const PICK =
  "flex w-full flex-wrap items-center justify-between gap-x-3 px-3 py-2 text-start text-sm " +
  "hover:bg-codiq-canvas";

function choices(product: Product): Variant[] {
  const usable = product.variants.filter((variant) => variant.isActive !== false);
  const named = usable.filter((variant) => optionName(variant, product));
  return named.length ? named : usable;
}

export function LinePicker({
  storeSlug,
  onPick,
  testIdPrefix = "manual-order",
}: {
  storeSlug: string;
  onPick: (product: Product, variant: Variant) => void;
  /** The bundle editor (م-4) reuses this picker under its own test ids. */
  testIdPrefix?: string;
}) {
  const [needle, setNeedle] = useState("");
  const { found, forbidden, why } = useProductSearch(storeSlug, needle);
  if (forbidden) return <p className="text-sm text-codiq-danger">{t("manualOrder.noCatalog")}</p>;
  return (
    <div className="space-y-2">
      <TextField
        data-testid={`${testIdPrefix}-search`}
        value={needle}
        placeholder={t("manualOrder.search")}
        onChange={(event) => setNeedle(event.target.value)}
      />
      <Notice tone="danger">{why}</Notice>
      {found.length ? (
        <ul className="divide-y divide-codiq-border rounded-xl border border-codiq-border">
          {found.flatMap((product) =>
            choices(product).map((variant) => (
              <li key={variant.id}>
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-pick`}
                  onClick={() => {
                    onPick(product, variant);
                    setNeedle("");
                  }}
                  className={PICK}
                >
                  <span className="font-semibold text-codiq-text">
                    {lineName(product.name, variant.name)}
                  </span>
                  <span className="shrink-0 text-xs text-codiq-text-muted tabular-nums">
                    {t("manualOrder.priceStock", {
                      price: money.format(livePriceIqd(variant.priceIqd ?? 0, product.cuts)),
                      stock: money.format(variant.stockQuantity ?? 0),
                    })}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}

function whole(text: string, max: number) {
  const value = Math.floor(Number(text));
  return Number.isFinite(value) ? Math.min(Math.max(value, 0), max) : 0;
}

function LineNumber(props: {
  label: string;
  testId: string;
  value: number;
  range: [min: number, max: number];
  onChange: (value: number) => void;
}) {
  const [min, max] = props.range;
  return (
    <label className="grid gap-1 text-[11px] font-bold text-codiq-text-muted">
      {props.label}
      <NumberField
        min={min}
        max={max}
        data-testid={props.testId}
        className="w-28"
        value={props.value}
        onChange={(event) => props.onChange(Math.max(min, whole(event.target.value, max)))}
      />
    </label>
  );
}

function LineRow({
  line,
  refused,
  onChange,
  onRemove,
}: {
  line: Line;
  refused?: string;
  onChange: (line: Line) => void;
  onRemove: () => void;
}) {
  const lineTotal = linePrice(line) * line.quantity;
  return (
    <li
      data-testid="manual-order-line"
      className="grid gap-2 py-3 sm:grid-cols-[1fr_auto_auto_auto]"
    >
      <div className="min-w-0">
        <p className="text-sm font-bold text-codiq-text">
          {line.productName}
          {line.variantName ? ` — ${line.variantName}` : ""}
        </p>
        <p className="text-xs text-codiq-text-muted tabular-nums">
          {t("manualOrder.linePrice", {
            price: money.format(linePrice(line)),
            total: money.format(lineTotal - line.discountIqd),
          })}
        </p>
        <Notice tone="danger" size="sm">
          {refused}
        </Notice>
      </div>
      <LineNumber
        label={t("manualOrder.quantity")}
        testId="manual-order-quantity"
        value={line.quantity}
        range={[1, 999]}
        onChange={(quantity) => onChange({ ...line, quantity })}
      />
      <LineNumber
        label={t("manualOrder.discount")}
        testId="manual-order-discount"
        value={line.discountIqd}
        range={[0, lineTotal]}
        onChange={(discountIqd) => onChange({ ...line, discountIqd })}
      />
      <Button
        variant="ghost"
        size="icon-sm"
        type="button"
        aria-label={t("manualOrder.remove")}
        onClick={onRemove}
        className="self-end"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </li>
  );
}

export function LinesEditor({
  lines,
  refused,
  onLines,
}: {
  lines: Line[];
  /** variantId → why the server refused it (MANUAL_ORDER_LINES_REFUSED). */
  refused: Record<string, string>;
  onLines: (lines: Line[]) => void;
}) {
  if (!lines.length)
    return <p className="text-sm text-codiq-text-muted">{t("manualOrder.noLines")}</p>;
  return (
    <ul className="divide-y divide-codiq-border">
      {lines.map((line) => (
        <LineRow
          key={line.variantId}
          line={line}
          refused={refused[line.variantId]}
          onChange={(next) => onLines(lines.map((item) => (item === line ? next : item)))}
          onRemove={() => onLines(lines.filter((item) => item !== line))}
        />
      ))}
    </ul>
  );
}
