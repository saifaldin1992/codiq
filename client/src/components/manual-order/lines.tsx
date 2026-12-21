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
import type { Line } from "./model";

export const FIELD =
  "w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-sm " +
  "text-codiq-text outline-none focus:border-codiq-accent";

const PICK =
  "flex w-full items-center justify-between gap-3 px-3 py-2 text-start text-sm " +
  "hover:bg-codiq-canvas";
const REMOVE =
  "self-end rounded-xl p-2 text-codiq-text-muted hover:bg-codiq-danger-soft " +
  "hover:text-codiq-danger";

function choices(product: Product): Variant[] {
  const usable = product.variants.filter((variant) => variant.isActive !== false);
  const named = usable.filter((variant) => !variant.isDefault);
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
  const { found, forbidden } = useProductSearch(storeSlug, needle);
  if (forbidden) return <p className="text-sm text-codiq-danger">{t("manualOrder.noCatalog")}</p>;
  return (
    <div className="space-y-2">
      <input
        data-testid={`${testIdPrefix}-search`}
        className={FIELD}
        value={needle}
        placeholder={t("manualOrder.search")}
        onChange={(event) => setNeedle(event.target.value)}
      />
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
                  <span className="truncate font-semibold text-codiq-text">
                    {product.name}
                    {variant.isDefault ? "" : ` — ${variant.name}`}
                  </span>
                  <span className="shrink-0 text-xs text-codiq-text-muted tabular-nums">
                    {t("manualOrder.priceStock", {
                      price: money.format(variant.priceIqd ?? 0),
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
  const lineTotal = line.priceIqd * line.quantity;
  return (
    <li
      data-testid="manual-order-line"
      className="grid gap-2 py-3 sm:grid-cols-[1fr_auto_auto_auto]"
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-codiq-text">
          {line.productName}
          {line.variantName ? ` — ${line.variantName}` : ""}
        </p>
        <p className="text-xs text-codiq-text-muted tabular-nums">
          {t("manualOrder.linePrice", {
            price: money.format(line.priceIqd),
            total: money.format(lineTotal - line.discountIqd),
          })}
        </p>
        {refused ? <Notice tone="danger" size="sm">{refused}</Notice> : null}
      </div>
      <label className="grid gap-1 text-[11px] font-bold text-codiq-text-muted">
        {t("manualOrder.quantity")}
        <input
          type="number"
          min={1}
          max={999}
          data-testid="manual-order-quantity"
          className={`${FIELD} w-24`}
          value={line.quantity}
          onChange={(event) =>
            onChange({ ...line, quantity: Math.max(1, whole(event.target.value, 999)) })
          }
        />
      </label>
      <label className="grid gap-1 text-[11px] font-bold text-codiq-text-muted">
        {t("manualOrder.discount")}
        <input
          type="number"
          min={0}
          max={lineTotal}
          data-testid="manual-order-discount"
          className={`${FIELD} w-32`}
          value={line.discountIqd}
          onChange={(event) =>
            onChange({ ...line, discountIqd: whole(event.target.value, lineTotal) })
          }
        />
      </label>
      <button
        type="button"
        aria-label={t("manualOrder.remove")}
        onClick={onRemove}
        className={REMOVE}
      >
        <Trash2 className="h-4 w-4" />
      </button>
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
