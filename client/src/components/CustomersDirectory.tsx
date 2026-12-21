/**
 * codiq menus pass A — store customers (merchant and staff; the server enforces customers.view).
 * Segments: الجدد = سجّلوا خلال ٣٠ يوماً؛ شرائح النشاط في customers/activity.tsx (ت-2).
 */
import { useCallback, useEffect, useState } from "react";
import { CircleAlert, LoaderCircle, RefreshCw, Search, UsersRound } from "lucide-react";
import { CustomersEmpty } from "@/components/customers/empty";
import { SEGMENT_CHIPS, type Segment } from "@/components/customers/activity";
import {
  CUSTOMER_COLUMNS,
  CustomerRowCard,
  type CustomerColumn,
  type CustomerRow,
} from "@/components/customers/customer-row";
import { AppliedFiltersChip, ListViewMenu } from "@/components/ui/list-prefs";
import { useListPrefs } from "@/lib/list-prefs";
import { GroupsBar, useCustomerGroups } from "@/components/customers/groups-bar";
import { Button } from "@/components/ui/button";
import { useLatestOnly } from "@/hooks/useLatestRequest";
import { dashboardApi } from "@/lib/dashboard-api";

type CustomerPage = { customers: CustomerRow[]; nextCursor: string | null };

const api = <T,>(url: string, init?: RequestInit) => dashboardApi<T>(url, init);

/**
 * MD-1: the unified search links here with `?q=…` so a customer hit actually
 * lands on that customer instead of on an unfiltered directory. Read once at
 * mount — afterwards the field belongs to the merchant.
 */
function initialSearchFromLocation(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("q")?.trim() ?? "";
}

export function CustomersDirectory({ storeSlug }: { storeSlug?: string }) {
  const [customers, setCustomers] = useState<CustomerRow[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [segment, setSegment] = useState<Segment>("");
  const [group, setGroup] = useState(""); // ت-2: narrow to one of the store's groups
  const { groups, reload: reloadGroups } = useCustomerGroups(storeSlug);
  const [search, setSearch] = useState(initialSearchFromLocation);
  const [appliedSearch, setAppliedSearch] = useState(initialSearchFromLocation);
  const [failure, setFailure] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const view = useListPrefs<CustomerColumn>("customers"); // ل-10

  const latest = useLatestOnly();
  const load = useCallback(
    async (cursor?: string) => {
      if (!storeSlug) return;
      if (cursor) setLoadingMore(true);
      try {
        const params = new URLSearchParams({ limit: String(view.pageSize) });
        if (segment) params.set("segment", segment);
        if (group) params.set("group", group);
        if (appliedSearch.trim()) params.set("q", appliedSearch.trim());
        if (cursor) params.set("cursor", cursor);
        const path = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/customers`;
        const result = await latest(api<CustomerPage>(`${path}?${params.toString()}`));
        setCustomers((current) =>
          cursor ? [...(current ?? []), ...result.customers] : result.customers
        );
        setNextCursor(result.nextCursor);
        setFailure(null);
      } catch (error) {
        setFailure(error instanceof Error ? error.message : "تعذر تحميل العملاء.");
        if (!cursor) setCustomers(null);
      } finally {
        setLoadingMore(false);
      }
    },
    [latest, storeSlug, segment, group, appliedSearch, view.pageSize]
  );
  useEffect(() => {
    void load();
  }, [load]);

  if (!storeSlug) {
    return (
      <div className="max-w-[640px] rounded-2xl border border-codiq-border-strong bg-codiq-canvas px-4 py-3 text-sm leading-6 text-codiq-text-secondary">
        اختر متجراً من «متاجري» قبل قراءة العملاء.
      </div>
    );
  }

  const patchRow = (id: string, change: Partial<CustomerRow>) =>
    setCustomers((rows) =>
      (rows ?? []).map((row) => (row.id === id ? { ...row, ...change } : row))
    );

  const filterCount = [segment, group, appliedSearch].filter(Boolean).length;
  const clearFilters = () => {
    setSegment("");
    setGroup("");
    setSearch("");
    setAppliedSearch("");
  };
  return (
    <div className="max-w-[860px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-xs font-bold tracking-wide text-codiq-accent">
          <UsersRound className="h-4 w-4" /> عملاء المتجر الحالي — شرائح وبحث داخل صفحة واحدة
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <AppliedFiltersChip count={filterCount} onClear={clearFilters} />
          <ListViewMenu prefs={view} columns={CUSTOMER_COLUMNS} />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void load()}
            className="rounded-xl text-codiq-text-secondary"
          >
            <RefreshCw className="ml-1 h-4 w-4" /> تحديث
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="شرائح العملاء">
        {SEGMENT_CHIPS.map((chip) => (
          <button
            key={chip.value || "all"}
            type="button"
            onClick={() => setSegment(chip.value)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${segment === chip.value ? "bg-codiq-accent text-codiq-on-fill shadow-sm" : "bg-codiq-neutral-soft text-codiq-text-muted hover:bg-codiq-accent-soft hover:text-codiq-accent-hover"}`}
          >
            {chip.label}
          </button>
        ))}
      </div>
      <GroupsBar
        storeSlug={storeSlug}
        groups={groups}
        selected={group}
        onSelect={setGroup}
        onChanged={() => {
          void reloadGroups();
          void load();
        }}
      />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setAppliedSearch(search);
        }}
        className="flex max-w-md items-center gap-2"
      >
        <div className="relative flex-1">
          <Search className="absolute right-3 top-3 h-4 w-4 text-codiq-text-muted" />
          <input
            aria-label="البحث في العملاء"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="بحث بالاسم أو الهاتف أو البريد…"
            className="w-full rounded-xl border border-codiq-border-strong bg-codiq-surface py-2.5 pr-9 pl-3 text-sm text-codiq-text outline-none focus:border-codiq-accent focus:ring-4 focus:ring-codiq-accent/10"
          />
        </div>
        <Button
          type="submit"
          size="sm"
          className="rounded-xl bg-codiq-accent hover:bg-codiq-accent-hover"
        >
          بحث
        </Button>
      </form>
      {failure ? (
        <p className="flex items-center gap-2 rounded-2xl bg-codiq-danger-soft px-4 py-3 text-sm font-semibold text-codiq-danger">
          <CircleAlert className="h-4 w-4" /> {failure}
        </p>
      ) : null}
      {customers === null && !failure ? (
        <p className="text-sm text-codiq-text-muted">
          <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" /> جارٍ التحميل…
        </p>
      ) : null}
      {customers !== null && customers.length === 0 ? (
        <CustomersEmpty filtered={filterCount > 0} onClear={clearFilters} />
      ) : null}
      <div className="space-y-2">
        {customers?.map((customer) => (
          <CustomerRowCard
            key={customer.id}
            storeSlug={storeSlug}
            customer={customer}
            groups={groups}
            view={view}
            patch={(change) => patchRow(customer.id, change)}
            onGroupsChanged={() => void reloadGroups()}
            onError={setFailure}
          />
        ))}
      </div>
      {nextCursor ? (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            disabled={loadingMore}
            onClick={() => void load(nextCursor)}
            className="rounded-xl border-codiq-border-strong"
          >
            {loadingMore ? (
              <LoaderCircle className="ml-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="ml-2 h-4 w-4" />
            )}
            تحميل المزيد
          </Button>
        </div>
      ) : null}
    </div>
  );
}
