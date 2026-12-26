/** ق-532 — the products as rows; the cost and the profit only for whoever may see them. */
import { Badge } from "@/components/ui/badge";
import { Cell, Row, RowTable } from "@/components/ui/row-table";
import { t } from "@/i18n";
import { num } from "@/lib/locale";
import type { PriceRow } from "./plan";

/** «25,000», or «25,000 إلى 30,000» when the sizes differ; a dash for nothing. */
export function span(values: number[]) {
  if (!values.length) return "—";
  const [from, to] = [Math.min(...values), Math.max(...values)];
  return from === to ? num(from) : t("prices.range", { from: num(from), to: num(to) });
}

const costed = (row: PriceRow) =>
  row.variants.flatMap(({ priceIqd, costIqd }) => (costIqd == null ? [] : [{ priceIqd, costIqd }]));

function Profit({ row }: { row: PriceRow }) {
  const each = costed(row);
  const earned = each.map(({ priceIqd, costIqd }) => priceIqd - costIqd);
  const shares = each.map(({ priceIqd, costIqd }) =>
    priceIqd ? Math.round(((priceIqd - costIqd) / priceIqd) * 100) : 0
  );
  const tone = earned.some((amount) => amount <= 0) ? "text-codiq-danger" : "text-codiq-success";
  return (
    <span className={earned.length ? `font-bold ${tone}` : "text-codiq-text-muted"}>
      {span(earned)}
      {new Set(shares).size === 1 ? (
        <small className="block text-xs font-normal">
          {t("prices.percent", { percent: num(shares[0]) })}
        </small>
      ) : null}
    </span>
  );
}

type Props = {
  rows: PriceRow[];
  withCosts: boolean;
  picked: ReadonlySet<string>;
  /** Absent for whoever may not change prices: nothing to pick for. */
  onPick?: (id: string) => void;
};

function ProductRow({ row, withCosts, picked, onPick }: Omit<Props, "rows"> & { row: PriceRow }) {
  const on = picked.has(row.id);
  return (
    <Row data-testid={`price-row-${row.sku}`} className={on ? "bg-codiq-accent-soft" : undefined}>
      {onPick ? (
        <Cell>
          <input
            type="checkbox"
            aria-label={t("prices.pick", { name: row.name })}
            checked={on}
            onChange={() => onPick(row.id)}
            className="h-5 w-5 accent-codiq-accent"
          />
        </Cell>
      ) : null}
      <Cell className="min-w-0 flex-1 basis-3/4 md:basis-auto">
        <span className="block font-bold text-codiq-text">{row.name}</span>
        <span className="text-xs text-codiq-text-muted">
          {[row.category, row.isActive ? null : t("prices.hidden")].filter(Boolean).join(" · ")}
        </span>
      </Cell>
      {withCosts ? (
        <Cell label={t("prices.cost")}>{span(costed(row).map((one) => one.costIqd))}</Cell>
      ) : null}
      <Cell label={t("prices.price")} className="font-bold text-codiq-text">
        {span(row.variants.map((variant) => variant.priceIqd))}
      </Cell>
      {withCosts ? (
        <Cell label={t("prices.profit")}>
          <Profit row={row} />
        </Cell>
      ) : null}
      <Cell label={t("prices.stock")}>
        {row.stockQuantity > 0 ? (
          num(row.stockQuantity)
        ) : (
          <Badge tone="danger" size="sm">
            {t("prices.soldOut")}
          </Badge>
        )}
      </Cell>
    </Row>
  );
}

export function PriceRows({ rows, ...rest }: Props) {
  const heads = [
    ...(rest.onPick ? [""] : []),
    t("prices.product"),
    ...(rest.withCosts ? [t("prices.cost")] : []),
    t("prices.price"),
    ...(rest.withCosts ? [t("prices.profit")] : []),
    t("prices.stock"),
  ];
  return (
    <RowTable heads={heads} testId="price-table">
      {rows.map((row) => (
        <ProductRow key={row.id} row={row} {...rest} />
      ))}
    </RowTable>
  );
}
