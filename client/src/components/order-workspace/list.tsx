/**
 * The orders list. ق-472: on a phone the first order is in sight — above it stand the search, one
 * button for the filters and the statuses in a line; what is done with ticked orders shows once
 * something is ticked, and an order that arrives joins by itself.
 */
import { useId, useState } from "react";
import { LoaderCircle, PackageOpen, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { AppliedFiltersChip } from "@/components/ui/list-prefs";
import { t } from "@/i18n";
import { useListPrefs } from "@/lib/list-prefs";
import { numberFormat } from "@/lib/locale";
import { appliedFilterCount, unfiltered, type AppliedOrderFilters } from "@/lib/order-board";
import { ArrivedNotice } from "./arrived-notice";
import { BulkBar } from "./bulk-bar";
import { FailedWithRetry } from "./failed-with-retry";
import { FilterPanel } from "./filter-panel";
import { FiltersButton, SearchBox, StatusTabs } from "./list-bar";
import { OrderRow, type OrderColumn } from "./order-row";
import { ACTION_NEEDED_STATUSES, LoadingCard } from "./shared";
import type { ListMode, Scope, StatusFilter } from "./shared";
import { chipCount } from "./status-counts";
import { useBulk, type Bulk } from "./use-bulk";
import { useOrderList } from "./use-order-list";

type List = ReturnType<typeof useOrderList>;

export function OrderList(props: {
  scope: Scope;
  mode: ListMode;
  navigate: (path: string) => void;
}) {
  const { scope, mode, navigate } = props;
  const status: StatusFilter = mode.preset ?? mode.status ?? "";
  const view = useListPrefs<OrderColumn>("orders"); // ل-10: columns and rows per page
  const list = useOrderList(scope, status, view.pageSize);
  const { applied, setApplied, orders, load } = list;
  const bulk = useBulk({
    scope,
    orders,
    onDone: () => void load(),
    onFailure: list.setFailure,
  });
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const filterCount = appliedFilterCount(applied, status); // ل-10 / ل-11
  const change = (part: Partial<AppliedOrderFilters>) => {
    bulk.clear(); // the rows it pointed at may no longer be listed
    setApplied((current) => ({ ...current, ...part }));
  };
  const clear = () => change(unfiltered(status));
  return (
    <section className="space-y-3">
      <Card look="sm" className="p-3 sm:p-5">
        <div className="flex items-center gap-2">
          <SearchBox
            applied={applied.q}
            hint={t("orders.board.searchHint")}
            onSearch={(q) => change({ q })}
          />
          <FiltersButton
            open={open}
            count={filterCount}
            panelId={panelId}
            onToggle={() => setOpen(!open)}
          />
        </div>
        <StatusTabs
          merchant={scope.kind === "merchant"}
          chosen={applied.status}
          board={list.board}
          onChoose={(next) => change({ status: next })}
        />
        {open ? (
          <FilterPanel
            {...{ id: panelId, scope, applied, view, board: list.board }}
            tags={list.availableTags}
            onChange={change}
            onClear={clear}
            onClose={() => setOpen(false)}
          />
        ) : null}
      </Card>
      <ArrivedNotice count={list.arrived.unseen} onSee={list.arrived.see} />
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2 px-1">
        <ListNumbers list={list} />
        <AppliedFiltersChip count={filterCount} onClear={clear} />
        {scope.kind === "merchant" && orders.length ? <PickAll bulk={bulk} /> : null}
      </div>
      {scope.kind === "merchant" ? <BulkBar bulk={bulk} storeSlug={scope.storeSlug} /> : null}
      <FailedWithRetry
        words={list.failure}
        label={t("orders.list.again")}
        onRetry={() => void load()}
      />
      {list.busy === "first" ? (
        <LoadingCard />
      ) : (
        orders.map((order) => (
          <OrderRow
            key={order.id}
            {...{ order, scope, view, navigate, board: list.board }}
            justArrived={list.arrived.marked.includes(order.id)}
            selected={bulk.chosen.includes(order.id)}
            onToggle={() => bulk.toggle(order.id)}
          />
        ))
      )}
      {list.busy !== "first" && !orders.length ? (
        <Nothing tag={applied.tag} filtered={filterCount > 0} onClear={clear} />
      ) : null}
      <MoreButton list={list} />
    </section>
  );
}

/** How many orders this view holds, and how many of them are on screen. */
function ListNumbers({ list }: { list: List }) {
  const { applied, board, orders, cursor } = list;
  const count = chipCount(board, applied.status, ACTION_NEEDED_STATUSES);
  if (count === null) return null;
  const said = { count: numberFormat.format(count), shown: numberFormat.format(orders.length) };
  return (
    <p data-testid="orders-count" className="text-xs font-bold text-codiq-text-secondary">
      {t("orders.list.count", said)}
      {cursor ? (
        <span className="font-semibold text-codiq-text-muted">
          {" · "}
          {t("orders.list.shown", said)}
        </span>
      ) : null}
    </p>
  );
}

function PickAll({ bulk }: { bulk: Bulk }) {
  return (
    <label className="flex items-center gap-2 text-xs font-bold text-codiq-text-secondary">
      <input
        type="checkbox"
        data-testid="orders-bulk-select-all"
        aria-label={t("orders.bulk.allLabel")}
        checked={bulk.all}
        onChange={bulk.toggleAll}
        className="h-4 w-4 accent-codiq-accent"
      />
      {t("orders.bulk.all")}
    </label>
  );
}

function Nothing(props: { tag: string; filtered: boolean; onClear: () => void }) {
  const { tag, filtered, onClear } = props;
  return (
    <EmptyState
      icon={PackageOpen}
      title={t("empty.orders.title")}
      hint={tag ? t("empty.orders.tagHint", { tag }) : t("empty.orders.hint")}
      action={filtered ? { label: t("empty.orders.clear"), onClick: onClear } : null}
      testId="orders-empty"
    />
  );
}

function MoreButton({ list: { cursor, busy, load } }: { list: List }) {
  if (!cursor || busy === "first") return null;
  const Icon = busy === "more" ? LoaderCircle : RefreshCw;
  return (
    <div className="flex justify-center">
      <Button
        type="button"
        variant="outline"
        disabled={busy === "more"}
        onClick={() => void load(cursor)}
      >
        <Icon className={busy === "more" ? "animate-spin" : undefined} />
        {t("orders.list.more")}
      </Button>
    </div>
  );
}
