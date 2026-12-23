/**
 * ق-472 — every filter of the orders list in one place, opened by one button: the store's tags,
 * the finer filters (each acts at once) and the dates (they act with «اعرض النتائج», which also
 * folds the panel). The list's own settings and its file are here too.
 */
import { useEffect, useState } from "react";
import { FileDown } from "lucide-react";
import { Button, buttonLook } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { TextField } from "@/components/ui/field";
import { ListViewMenu } from "@/components/ui/list-prefs";
import { t } from "@/i18n";
import type { ListPrefs } from "@/lib/list-prefs";
import type { AppliedOrderFilters } from "@/lib/order-board";
import { ordersExportHref } from "@/lib/order-export";
import { BoardFilterBar } from "./board-filters";
import { ORDER_COLUMNS, type OrderColumn } from "./order-row";
import { ACTION_NEEDED_STATUSES, basePath, FilterField, type Scope } from "./shared";
import type { Board } from "./status-counts";

type Filters = AppliedOrderFilters;
type Props = {
  id: string;
  scope: Scope;
  applied: Filters;
  board: Board | null;
  tags: string[];
  view: ListPrefs<OrderColumn>;
  onChange: (part: Partial<Filters>) => void;
  onClear: () => void;
  onClose: () => void;
};

export function FilterPanel(props: Props) {
  const { id, scope, applied, board, tags, view, onChange } = props;
  const merchant = scope.kind === "merchant";
  return (
    <div
      id={id}
      data-testid="orders-filter-panel"
      className="mt-4 space-y-4 border-t border-codiq-border pt-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <ListViewMenu prefs={view} columns={ORDER_COLUMNS} />
        {/* Phase 20B-3 (D-25): the CSV of the filters on screen; the merchant's list only. */}
        {merchant ? (
          <a
            data-testid="orders-export-csv"
            href={ordersExportHref(basePath(scope), applied, ACTION_NEEDED_STATUSES)}
            download
            className={buttonLook({ variant: "outline", size: "sm" })}
          >
            <FileDown />
            {t("orders.list.export")}
          </a>
        ) : null}
      </div>
      {merchant && tags.length ? (
        <TagChips tags={tags} chosen={applied.tag} onChoose={(tag) => onChange({ tag })} />
      ) : null}
      {merchant ? (
        <BoardFilterBar
          storeSlug={scope.storeSlug}
          value={applied.board}
          board={board}
          onChange={(next) => onChange({ board: next })}
        />
      ) : null}
      <TypedFilters {...props} />
    </div>
  );
}

function TagChips(props: { tags: string[]; chosen: string; onChoose: (tag: string) => void }) {
  const { tags, chosen, onChoose } = props;
  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      data-testid="order-tag-filters"
      role="group"
      aria-label={t("orders.list.tagsLabel")}
    >
      <span className="text-[11px] font-bold text-codiq-text-muted">{t("orders.list.tags")}</span>
      <Chip on={chosen === ""} onClick={() => onChoose("")}>
        {t("orders.list.anyTag")}
      </Chip>
      {tags.map((tag) => (
        <Chip
          on={chosen === tag}
          key={tag}
          data-testid={`order-tag-filter-${tag}`}
          onClick={() => onChoose(chosen === tag ? "" : tag)}
        >
          {tag}
        </Chip>
      ))}
    </div>
  );
}

const typedOf = ({ from, to, storeSlug, merchantId }: Filters) => ({
  from,
  to,
  storeSlug,
  merchantId,
});
type Typed = ReturnType<typeof typedOf>;

const DATES = [
  { name: "from", label: "orders.list.from", type: "date" },
  { name: "to", label: "orders.list.to", type: "date" },
] as const;
const OWNERS = [
  { name: "storeSlug", label: "orders.list.store", type: "text" },
  { name: "merchantId", label: "orders.list.merchant", type: "text" },
] as const;

/** What is typed, and acts when he asks for the results. */
function TypedFilters({ scope, applied, onChange, onClear, onClose }: Props) {
  const [typed, setTyped] = useState<Typed>(() => typedOf(applied));
  useEffect(() => setTyped(typedOf(applied)), [applied]);
  const fields = scope.kind === "platform" ? [...DATES, ...OWNERS] : DATES;
  return (
    <form
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      onSubmit={(event) => {
        event.preventDefault();
        onChange(typed);
        onClose();
      }}
    >
      {fields.map(({ name, label, type }) => (
        <FilterField key={name} label={t(label)}>
          <TextField
            aria-label={t(label)}
            type={type}
            value={typed[name]}
            onChange={(event) => setTyped({ ...typed, [name]: event.target.value })}
          />
        </FilterField>
      ))}
      <div className="flex items-end gap-2">
        <Button type="submit">{t("orders.list.results")}</Button>
        <Button type="button" variant="outline" onClick={onClear}>
          {t("orders.list.clear")}
        </Button>
      </div>
    </form>
  );
}
