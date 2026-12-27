/**
 * codiq menus pass A — store customers (merchant and staff; the server enforces customers.view).
 * Segments: الجدد = سجّلوا خلال ٣٠ يوماً؛ شرائح النشاط في customers/activity.tsx (ت-2).
 */
import "@/i18n/for-store-desk";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { SearchCapped } from "@/components/SearchCapped";
import { useCallback, useEffect, useState } from "react";
import { Search, UsersRound } from "lucide-react";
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
import { RefreshButton } from "@/components/RefreshButton";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useLatestOnly } from "@/hooks/useLatestRequest";
import { dashboardApi } from "@/lib/dashboard-api";
import { LoadingLine } from "@/components/ui/loading-line";
import { SectionLabel } from "@/components/ui/section-label";
import { TextField } from "@/components/ui/field";
import { Chip } from "@/components/ui/chip";

type CustomerPage = {
  customers: CustomerRow[];
  nextCursor: string | null;
  searchCapped: boolean;
};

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
  const [searchCapped, setSearchCapped] = useState(false);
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
        setSearchCapped(result.searchCapped);
        setFailure(null);
      } catch (error) {
        setFailure(error instanceof Error ? error.message : "تعذر تحميل الزبائن.");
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
        اختر متجراً من «متاجري» قبل قراءة الزبائن.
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
        <SectionLabel icon={UsersRound}>
          زبائن المتجر الحالي — شرائح وبحث داخل صفحة واحدة
        </SectionLabel>
        <div className="flex flex-wrap items-center gap-2">
          <AppliedFiltersChip count={filterCount} onClear={clearFilters} />
          <ListViewMenu prefs={view} columns={CUSTOMER_COLUMNS} />
          <RefreshButton onClick={() => void load()} />
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="شرائح الزبائن">
        {SEGMENT_CHIPS.map((chip) => (
          <Chip
            on={segment === chip.value}
            key={chip.value || "all"}
            onClick={() => setSegment(chip.value)}
          >
            {chip.label()}
          </Chip>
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
          <TextField
            aria-label="البحث في الزبائن"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="بحث بالاسم أو الهاتف أو البريد…"
            className="pr-9 pl-3"
          />
        </div>
        <Button
          type="submit"
          size="sm"
          className="bg-codiq-accent hover:bg-codiq-accent-hover"
        >
          بحث
        </Button>
      </form>
      <Notice tone="danger">{failure}</Notice>
      {customers === null && !failure ? (
        <LoadingLine />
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
      <SearchCapped on={searchCapped} />
      <LoadMoreButton
        cursor={nextCursor}
        busy={loadingMore}
        onLoad={(after) => void load(after)}
      />
    </div>
  );
}
