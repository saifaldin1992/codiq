/** ق-530 — every combination the picked sizes and colours make: its pieces, its price, hidden. */
import { useState } from "react";
import { SwatchDot } from "@/components/variants/swatch";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { countedCombinations } from "./count-words";
import { type Options, type Row, rowsOf, shownRows, type Written } from "./combinations";

type Props = { options: Options; onChange: (options: Options) => void; price: string };
const NUMBER = { type: "number", min: "0", inputMode: "numeric" } as const;

function SameForAll({ options, onChange }: Omit<Props, "price">) {
  const [stock, setStock] = useState("");
  const apply = () => {
    const rows = rowsOf(options).map(({ key }) => [key, { ...options.written[key], stock }]);
    onChange({ ...options, written: { ...options.written, ...Object.fromEntries(rows) } });
  };
  return (
    <div className="flex items-end gap-2">
      <label className="min-w-0 flex-1 text-xs font-bold text-codiq-text-secondary">
        <span className="mb-1.5 block">{t("options.sameStock")}</span>
        <TextField
          {...NUMBER}
          value={stock}
          data-testid="option-same-stock"
          onChange={(event) => setStock(event.target.value)}
        />
      </label>
      <Button type="button" variant="outline" disabled={!stock.trim()} onClick={apply}>
        {t("options.apply")}
      </Button>
    </div>
  );
}

function Line(props: {
  row: Row;
  written: Written;
  price: string;
  onWrite: (change: Written) => void;
}) {
  const { row, written, onWrite } = props;
  const off = Boolean(written.off);
  const box = (name: "stock" | "price", label: string, placeholder?: string) => (
    <label className="text-xs text-codiq-text-muted">
      <span className="mb-1 block">{label}</span>
      <TextField
        {...NUMBER}
        aria-label={`${label} ${row.label}`}
        placeholder={placeholder}
        disabled={off || (name === "stock" && written.held !== undefined)}
        value={(name === "stock" ? written.held : undefined) ?? written[name] ?? ""}
        onChange={(event) => onWrite({ [name]: event.target.value })}
      />
    </label>
  );
  return (
    <li
      data-testid="option-row"
      className="grid grid-cols-[1fr_1.3fr_auto] items-end gap-x-2.5 gap-y-2 border-t border-codiq-border py-3 first:border-t-0 lg:grid-cols-[1.6fr_96px_130px_auto]"
    >
      <span
        className={cn(
          "col-span-full flex items-center text-sm font-bold text-codiq-text lg:col-span-1 lg:self-center",
          off && "text-codiq-text-muted line-through"
        )}
      >
        <SwatchDot color={row.colour?.swatch} />
        {row.label}
      </span>
      {box("stock", t("options.stock"), "0")}
      {box("price", t("options.price"), props.price || "0")}
      <Button type="button" variant="outline" onClick={() => onWrite({ off: !off })}>
        {t(off ? "options.show" : "options.hide")}
      </Button>
    </li>
  );
}

export function CombinationList({ options, onChange, price }: Props) {
  const rows = rowsOf(options);
  if (!rows.length) return null;
  const write = (key: string, change: Written) =>
    onChange({
      ...options,
      written: { ...options.written, [key]: { ...options.written[key], ...change } },
    });
  return (
    <div className="space-y-4 border-t border-codiq-border pt-4">
      <h3 className="font-bold text-codiq-text" data-testid="option-count" role="status">
        {countedCombinations(shownRows(options).length)}
      </h3>
      <SameForAll options={options} onChange={onChange} />
      <ul>
        {rows.map((row) => (
          <Line
            key={row.key}
            row={row}
            price={price}
            written={options.written[row.key] ?? {}}
            onWrite={(change) => write(row.key, change)}
          />
        ))}
      </ul>
      <p className="text-xs leading-6 text-codiq-text-muted">{t("options.codes")}</p>
    </div>
  );
}
