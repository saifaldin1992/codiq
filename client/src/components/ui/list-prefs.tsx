/**
 * Ideas study ل-10 — the shared list controls: a «العرض» menu (which columns show, how many rows
 * a page loads) and a chip that counts the applied filters and clears them in one press.
 */
import { useId, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PAGE_SIZES, type ListPrefs, type PageSize } from "@/lib/list-prefs";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { num } from "@/lib/locale";

export function ListViewMenu<Column extends string>({
  prefs,
  columns,
  legend = "list.columns",
}: {
  prefs: ListPrefs<Column>;
  columns: readonly Column[];
  /** What the choices are called: table columns, or what a card shows (the products list). */
  legend?: MessageKey;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="relative">
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-expanded={open}
        aria-controls={panelId}
        data-testid="list-view"
        onClick={() => setOpen((value) => !value)}
      >
        <SlidersHorizontal className="ml-1 h-3.5 w-3.5" />
        {t("list.view")}
      </Button>
      {open ? <ViewPanel id={panelId} prefs={prefs} columns={columns} legend={legend} /> : null}
    </div>
  );
}

function ViewPanel<Column extends string>({
  id,
  prefs,
  columns,
  legend,
}: {
  id: string;
  prefs: ListPrefs<Column>;
  columns: readonly Column[];
  legend: MessageKey;
}) {
  return (
    <div
      id={id}
      data-testid="list-view-panel"
      className="absolute left-0 z-30 mt-2 w-56 space-y-3 rounded-2xl border border-codiq-border bg-codiq-surface p-3 text-xs shadow-lg"
    >
      <fieldset className="space-y-1.5">
        <legend className="mb-1 font-bold text-codiq-text-secondary">{t(legend)}</legend>
        {columns.map((column) => (
          <label key={column} className="flex items-center gap-2 text-codiq-text">
            <input
              type="checkbox"
              data-testid={`list-col-${column}`}
              checked={prefs.shows(column)}
              onChange={() => prefs.toggle(column)}
              className="h-4 w-4 accent-codiq-accent"
            />
            {t(`list.col.${column}` as MessageKey)}
          </label>
        ))}
      </fieldset>
      <label className="block font-bold text-codiq-text-secondary">
        {t("list.pageSize")}
        <select
          data-testid="list-page-size"
          value={prefs.pageSize}
          onChange={(event) => prefs.setPageSize(Number(event.target.value) as PageSize)}
          className="mt-1 w-full rounded-xl border border-codiq-field-line bg-codiq-surface px-2 py-1.5 text-codiq-text"
        >
          {PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {num(size)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function AppliedFiltersChip({ count, onClear }: { count: number; onClear: () => void }) {
  if (!count) return null;
  return (
    <button
      type="button"
      data-testid="applied-filters"
      onClick={onClear}
      aria-label={`${t("list.applied", { count })} — ${t("list.clearApplied")}`}
      className="inline-flex items-center gap-1 rounded-full bg-codiq-accent-soft px-3 py-1.5 text-xs font-bold text-codiq-accent-hover hover:bg-codiq-accent hover:text-codiq-on-fill"
    >
      {t("list.applied", { count })}
      <X className="h-3.5 w-3.5" />
    </button>
  );
}
