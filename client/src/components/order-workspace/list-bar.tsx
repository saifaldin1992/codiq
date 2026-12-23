/**
 * ق-472 — what stands above the orders: the search box, one button for every filter, and the
 * statuses in a line with their numbers. On a phone that is all, so the first order is in sight.
 */
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { TextField } from "@/components/ui/field";
import { t } from "@/i18n";
import { numberFormat } from "@/lib/locale";
import { cn } from "@/lib/utils";
import type { AppliedOrderFilters } from "@/lib/order-board";
import { ACTION_NEEDED_STATUSES, statuses } from "./shared";
import { chipCount, type Board } from "./status-counts";

export function SearchBox(props: { applied: string; hint: string; onSearch: (q: string) => void }) {
  const { applied, hint, onSearch } = props;
  const [typed, setTyped] = useState(applied);
  useEffect(() => setTyped(applied), [applied]);
  return (
    <form
      role="search"
      className="relative min-w-0 flex-1"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(typed);
      }}
    >
      <button
        type="submit"
        aria-label={t("orders.list.searchRun")}
        className="absolute inset-y-0 right-0 grid w-10 place-items-center text-codiq-text-muted"
      >
        <Search className="h-4 w-4" />
      </button>
      <TextField
        type="search"
        enterKeyHint="search"
        aria-label={t("orders.list.search")}
        value={typed}
        onChange={(event) => {
          setTyped(event.target.value);
          if (!event.target.value) onSearch(""); // emptied: the whole list is back
        }}
        placeholder={hint}
        className="pr-10 pl-3"
      />
    </form>
  );
}

export function FiltersButton(props: {
  open: boolean;
  count: number;
  panelId: string;
  onToggle: () => void;
}) {
  const { open, count, panelId, onToggle } = props;
  return (
    <Button
      type="button"
      variant="outline"
      aria-expanded={open}
      aria-controls={panelId}
      data-testid="orders-filters"
      onClick={onToggle}
      className="px-4"
    >
      <SlidersHorizontal />
      {t("orders.list.filters")}
      {count ? (
        <Badge tone="accent" size="sm">
          {numberFormat.format(count)}
        </Badge>
      ) : null}
      <ChevronDown className={cn("max-sm:hidden", open && "rotate-180")} />
    </Button>
  );
}

const TABS = ["action-needed", "unconfirmed", "", ...Object.keys(statuses)];

function tabLabel(value: string) {
  if (value === "action-needed") return t("orders.list.needsAction");
  if (value === "unconfirmed") return t("orderContact.unconfirmed");
  return value === "" ? t("orders.list.all") : statuses[value as keyof typeof statuses].label;
}

export function StatusTabs(props: {
  /** The store's own list: who still has to be called is the store's work, not the platform's. */
  merchant: boolean;
  chosen: AppliedOrderFilters["status"];
  board: Board | null;
  onChoose: (value: string) => void;
}) {
  const { merchant, chosen, board, onChoose } = props;
  const row = useRef<HTMLDivElement>(null);
  // On a phone the line slides: an old link to «مرتجعة» opens with its tab in sight.
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>("[aria-current]");
    if (on && row.current) row.current.scrollLeft = on.offsetLeft - row.current.offsetWidth / 2;
  }, [chosen]);
  return (
    <div
      ref={row}
      role="group"
      aria-label={t("orders.list.byStatus")}
      className="relative mt-3 flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
    >
      {TABS.filter((value) => merchant || value !== "unconfirmed").map((value) => {
        const count = chipCount(board, value, ACTION_NEEDED_STATUSES);
        return (
          <Chip
            on={chosen === value}
            key={value || "all"}
            onClick={() => onChoose(value)}
            aria-current={chosen === value ? "page" : undefined}
          >
            {tabLabel(value)} {count === null ? "" : numberFormat.format(count)}
          </Chip>
        );
      })}
    </div>
  );
}
