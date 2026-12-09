/**
 * The orders workspace — list. Split verbatim from OrderWorkspace.tsx (review batch 7, ت-٢);
 * OrderWorkspace.tsx re-exports what it always exported.
 */
import { useState, useCallback, useEffect, useMemo } from "react";
import { type PrintKind, OrderPrintSheet } from "@/components/OrderPrintSheet";
import {
  FileDown,
  LoaderCircle,
  ListChecks,
  Printer,
  Search,
  UserRound,
  Store,
  CalendarDays,
  PackageOpen,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { dayEndIso, dayStartIso } from "@/lib/baghdad-time";
import { useLatestOnly } from "@/hooks/useLatestRequest";
import { ordersExportHref } from "@/lib/order-export";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  type Scope,
  type ListMode,
  type StatusFilter,
  type OrderStatus,
  type Order,
  type BulkSummary,
  ACTION_NEEDED_STATUSES,
  api,
  sortOrdersDesc,
  errorMessage,
  BULK_ORDER_LIMIT,
  TERMINAL_STATUSES,
  statuses,
  bulkFailureLabels,
  FilterField,
  Notice,
  LoadingCard,
  detailPath,
  StatusBadge,
  formatAmount,
  formatDate,
  basePath,
} from "./shared";

export function OrderList({
  scope,
  mode,
  navigate,
}: {
  scope: Scope;
  mode: ListMode;
  navigate: (path: string) => void;
}) {
  const modeStatus: StatusFilter = mode.preset ?? mode.status ?? "";
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [storeSlug, setStoreSlug] = useState("");
  const [merchantId, setMerchantId] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus | "">(mode.status ?? "");
  const [applied, setApplied] = useState({
    q: "",
    from: "",
    to: "",
    storeSlug: "",
    merchantId: "",
    status: modeStatus as StatusFilter,
    tag: "",
  });
  const [orders, setOrders] = useState<Order[]>([]);
  // One pagination cursor per fetched status stream ("" = no status filter);
  // the «بحاجة لإجراء» composite keeps a cursor for new and processing at once.
  const [cursors, setCursors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // MD-1: multi-select + bulk transition, and the SERVER-side internal-tag filter.
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<OrderStatus | "">("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkSummary, setBulkSummary] = useState<BulkSummary | null>(null);
  // MD-2: printing reads the SAME selection the bulk bar acts on, so what is
  // printed is exactly what was chosen — no second, divergent notion of "these".
  const [printKind, setPrintKind] = useState<PrintKind | null>(null);
  // Every tag the STORE uses, from the server — not only the tags on the loaded page.
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  // Confirmation gate for irreversible bulk targets (see TERMINAL_STATUSES).
  const [confirmTerminal, setConfirmTerminal] = useState<OrderStatus | null>(null);
  const ordersApiPath = basePath(scope); // the same two paths, written once in shared
  const latest = useLatestOnly(); // a slow answer for the previous filter never paints this one

  const load = useCallback(
    async (cursorMap?: Record<string, string>, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const statusKeys: readonly string[] =
          applied.status === "action-needed" ? ACTION_NEEDED_STATUSES : [applied.status];
        const targets = append ? statusKeys.filter((key) => cursorMap?.[key]) : statusKeys;
        const results = await latest(
          Promise.all(
            targets.map(async (statusKey) => {
              const params = new URLSearchParams({ limit: "25" });
              if (applied.q.trim()) params.set("q", applied.q.trim());
              if (applied.from) params.set("from", dayStartIso(applied.from));
              if (applied.to) params.set("to", dayEndIso(applied.to));
              if (statusKey) params.set("status", statusKey);
              // MD-1 review fix: the SERVER filters by tag across the whole store, so the rows on
              // screen (the rows a bulk action touches) are the real matches, not a page's subset.
              if (scope.kind === "merchant" && applied.tag) params.set("tag", applied.tag);
              if (scope.kind === "platform" && applied.storeSlug.trim())
                params.set("storeSlug", applied.storeSlug.trim());
              if (scope.kind === "platform" && applied.merchantId.trim())
                params.set("merchantId", applied.merchantId.trim());
              if (append && cursorMap?.[statusKey]) params.set("cursor", cursorMap[statusKey]);
              return {
                statusKey,
                page: await api<{
                  orders: Order[];
                  nextCursor: string | null;
                  availableTags?: string[];
                }>(`${ordersApiPath}?${params.toString()}`),
              };
            })
          )
        );
        const fetched = results.flatMap((result) => result.page.orders);
        const facets = results.find((result) => result.page.availableTags)?.page.availableTags;
        if (facets) setAvailableTags(facets);
        // A fresh page invalidates the selection: the rows it pointed at may no longer be listed.
        if (!append) setSelected([]);
        setOrders((current) => sortOrdersDesc(append ? [...current, ...fetched] : fetched));
        setCursors((current) => {
          const next = append ? { ...current } : {};
          for (const { statusKey, page } of results) {
            if (page.nextCursor) next[statusKey] = page.nextCursor;
            else delete next[statusKey];
          }
          return next;
        });
        setFailure(null);
      } catch (error) {
        setFailure(errorMessage(error));
        if (!append) setOrders([]);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [applied, ordersApiPath, scope.kind, latest]
  );

  useEffect(() => {
    setSelectedStatus(mode.status ?? "");
    setApplied((current) => ({ ...current, status: modeStatus }));
  }, [modeStatus, mode.status]);
  useEffect(() => {
    void load();
  }, [load]);

  function applyFilters(event: React.FormEvent) {
    event.preventDefault();
    setApplied((current) => ({
      ...current,
      q: query,
      from,
      to,
      storeSlug,
      merchantId,
      status: selectedStatus,
    }));
  }
  function clearFilters() {
    setQuery("");
    setFrom("");
    setTo("");
    setStoreSlug("");
    setMerchantId("");
    setSelectedStatus(mode.status ?? "");
    setApplied({
      q: "",
      from: "",
      to: "",
      storeSlug: "",
      merchantId: "",
      status: modeStatus,
      tag: "",
    });
  }
  function selectStatusChip(value: StatusFilter) {
    setSelectedStatus(value === "action-needed" ? "" : value);
    setApplied((current) => ({ ...current, status: value }));
  }
  function selectTagChip(value: string) {
    setApplied((current) => ({ ...current, tag: current.tag === value ? "" : value }));
  }

  // ---------- MD-1: bulk transitions over the SERVER-filtered rows ----------
  const tagFilter = applied.tag;
  const visibleOrders = orders;
  const selectableIds = useMemo(() => visibleOrders.map((order) => order.id), [visibleOrders]);
  const selectedVisible = useMemo(
    () => selected.filter((id) => selectableIds.includes(id)),
    [selected, selectableIds]
  );
  const overBulkLimit = selectedVisible.length > BULK_ORDER_LIMIT;

  function toggleSelected(orderId: string) {
    setSelected((current) =>
      current.includes(orderId) ? current.filter((id) => id !== orderId) : [...current, orderId]
    );
  }
  function toggleSelectAll() {
    setSelected((current) =>
      selectableIds.every((id) => current.includes(id)) && selectableIds.length
        ? current.filter((id) => !selectableIds.includes(id))
        : Array.from(new Set([...current, ...selectableIds]))
    );
  }

  /**
   * The server performs the transitions ONE BY ONE through the same
   * `transitionOrderStatus` a single-order move uses (own transaction, own
   * expectedVersion, same guards and prescription gate). This handler only
   * ships the selection and renders the per-order outcome.
   */
  /**
   * A terminal target (`cancelled` / `rejected` / `returned`) is irreversible, so
   * it routes through a confirmation that names the exact count first. Every
   * other target runs straight away — the common path stays one click.
   */
  function requestBulkTransition() {
    if (scope.kind !== "merchant" || !bulkStatus || !selectedVisible.length || overBulkLimit)
      return;
    if (TERMINAL_STATUSES.includes(bulkStatus)) {
      setConfirmTerminal(bulkStatus);
      return;
    }
    void runBulkTransition();
  }

  async function runBulkTransition() {
    if (scope.kind !== "merchant" || !bulkStatus || !selectedVisible.length || overBulkLimit)
      return;
    setConfirmTerminal(null);
    setBulkBusy(true);
    setBulkSummary(null);
    try {
      const summary = await api<BulkSummary>(`${ordersApiPath}/bulk-status`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        // ق-219: each item carries the version THIS screen saw, so a stale board
        // is refused per order (ORDER_VERSION_CONFLICT in the summary) instead of
        // silently overwriting what a colleague moved a minute ago.
        body: JSON.stringify({
          toStatus: bulkStatus,
          orders: selectedVisible.map((orderId) => ({
            orderId,
            expectedVersion: orders.find((order) => order.id === orderId)?.version,
          })),
        }),
      });
      setBulkSummary(summary);
      setSelected([]);
      setFailure(null);
      await load();
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBulkBusy(false);
    }
  }

  // Counts are intentionally absent from the chips: the list endpoints return
  // cursor pages without totals, and eight count scans per visit would be the
  // heavier choice — deferred to the analytics work in 20B.
  const statusChips: { value: StatusFilter; label: string }[] = [
    { value: "action-needed", label: "بحاجة لإجراء" },
    { value: "", label: "الكل" },
    ...Object.entries(statuses).map(([value, status]) => ({
      value: value as StatusFilter,
      label: status.label,
    })),
  ];
  const hasMore = Object.keys(cursors).length > 0;
  const activeFilterLabel = `${applied.status === "action-needed" ? "بحاجة لإجراء" : applied.status ? statuses[applied.status].label : "كل الحالات"}${tagFilter ? ` · وسم «${tagFilter}»` : ""}`;
  // Phase 20B-3 (D-25): merchant-scope CSV export of the CURRENT filters —
  // one row per order item, streamed with a UTF-8 BOM. Platform scope has no
  // export endpoint, so the button never renders there.
  const exportHref =
    scope.kind === "merchant"
      ? ordersExportHref(ordersApiPath, applied, [...ACTION_NEEDED_STATUSES])
      : null;
  return (
    <section className="space-y-5" dir="rtl">
      <div className="rounded-[26px] bg-[var(--codiq-surface)] p-5 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-[var(--codiq-accent)]">
              طلبات {scope.kind === "merchant" ? "المتجر الحالي" : "المنصة"}
            </p>
            <h2 className="mt-1 text-xl font-bold text-[var(--codiq-text)]">{mode.title}</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--codiq-text-muted)]">
              {scope.kind === "merchant"
                ? "تعرض القائمة طلبات متجر الجلسة فقط."
                : "إشراف عالمي للقراءة فقط على طلبات المتاجر."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {exportHref ? (
              <a
                data-testid="orders-export-csv"
                href={exportHref}
                download
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-1.5 text-xs font-bold text-[var(--codiq-accent)] transition hover:bg-[var(--codiq-canvas)]"
              >
                <FileDown className="h-3.5 w-3.5" />
                تصدير CSV
              </a>
            ) : null}
            <span className="rounded-full bg-[var(--codiq-neutral-soft)] px-3 py-1.5 text-xs font-bold text-[var(--codiq-text-muted)]">
              {activeFilterLabel}
            </span>
          </div>
        </div>
        <div
          className="mt-4 flex flex-wrap gap-1.5"
          role="group"
          aria-label="تصفية سريعة حسب الحالة"
        >
          {statusChips.map((chip) => {
            const active = applied.status === chip.value;
            return (
              <button
                key={chip.value || "all"}
                type="button"
                onClick={() => selectStatusChip(chip.value)}
                aria-current={active ? "page" : undefined}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${active ? "bg-[var(--codiq-accent)] text-white shadow-sm" : "bg-[var(--codiq-neutral-soft)] text-[var(--codiq-text-muted)] hover:bg-[var(--codiq-accent-soft)] hover:text-[var(--codiq-accent-hover)]"}`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
        {scope.kind === "merchant" && availableTags.length ? (
          <div
            className="mt-3 flex flex-wrap items-center gap-1.5"
            data-testid="order-tag-filters"
            role="group"
            aria-label="تصفية بالوسوم الداخلية"
          >
            <span className="text-[11px] font-bold text-[#8391A4]">وسوم داخلية:</span>
            <button
              type="button"
              onClick={() => selectTagChip("")}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${tagFilter === "" ? "bg-[#39507A] text-white" : "bg-[var(--codiq-neutral-soft)] text-[var(--codiq-text-muted)] hover:bg-[var(--codiq-accent-soft)]"}`}
            >
              بلا تصفية
            </button>
            {availableTags.map((tag) => (
              <button
                key={tag}
                type="button"
                data-testid={`order-tag-filter-${tag}`}
                aria-pressed={tagFilter === tag}
                onClick={() => selectTagChip(tag)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${tagFilter === tag ? "bg-[#39507A] text-white" : "bg-[var(--codiq-neutral-soft)] text-[var(--codiq-text-secondary)] hover:bg-[var(--codiq-border-strong)]"}`}
              >
                {tag}
              </button>
            ))}
          </div>
        ) : null}
        {/* MD-1: bulk transition bar. The server runs each order through the same
          single-order state machine, so this is a convenience, never a shortcut. */}
        {scope.kind === "merchant" ? (
          <div
            className="mt-4 rounded-[20px] border border-[var(--codiq-border)] bg-[var(--codiq-surface-sunken)] p-3.5"
            data-testid="orders-bulk-bar"
          >
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-xs font-bold text-[var(--codiq-text-secondary)]">
                <input
                  type="checkbox"
                  data-testid="orders-bulk-select-all"
                  aria-label="تحديد كل الطلبات المعروضة"
                  checked={
                    selectableIds.length > 0 && selectableIds.every((id) => selected.includes(id))
                  }
                  onChange={toggleSelectAll}
                  className="h-4 w-4 accent-[var(--codiq-accent)]"
                />
                تحديد الكل
              </label>
              <span
                data-testid="orders-bulk-count"
                className="rounded-full bg-[var(--codiq-accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--codiq-accent-hover)]"
              >
                {selectedVisible.length} محدد
              </span>
              <select
                aria-label="الحالة الهدف للإجراء الجماعي"
                data-testid="orders-bulk-status"
                value={bulkStatus}
                onChange={(event) => setBulkStatus(event.target.value as OrderStatus | "")}
                className="rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2 text-xs text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
              >
                <option value="">اختر الحالة الهدف</option>
                {Object.entries(statuses).map(([value, status]) => (
                  <option key={value} value={value}>
                    {status.label}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                data-testid="orders-bulk-run"
                disabled={bulkBusy || !bulkStatus || !selectedVisible.length || overBulkLimit}
                onClick={requestBulkTransition}
                className="rounded-xl bg-[var(--codiq-accent)] hover:bg-[var(--codiq-accent-hover)]"
              >
                {bulkBusy ? (
                  <LoaderCircle className="ml-1 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ListChecks className="ml-1 h-3.5 w-3.5" />
                )}
                تنفيذ النقل
              </Button>
              {scope.kind === "merchant"
                ? [
                    { kind: "label" as PrintKind, label: "بوليصة" },
                    { kind: "invoice" as PrintKind, label: "فاتورة" },
                    { kind: "picking" as PrintKind, label: "قائمة تجهيز" },
                  ].map((sheet) => (
                    <Button
                      key={sheet.kind}
                      type="button"
                      size="sm"
                      variant="outline"
                      data-testid={`orders-print-${sheet.kind}`}
                      disabled={!selectedVisible.length || overBulkLimit}
                      onClick={() => setPrintKind(sheet.kind)}
                      className="rounded-xl"
                    >
                      <Printer className="ml-1 h-3.5 w-3.5" />
                      {sheet.label}
                    </Button>
                  ))
                : null}
              {selectedVisible.length ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelected([])}
                  className="rounded-xl text-[var(--codiq-text-muted)]"
                >
                  إلغاء التحديد
                </Button>
              ) : null}
            </div>
            {/* Irreversible-target confirmation. Rendered ONLY for terminal statuses,
            and it states the exact number of orders it is about to close. */}
            <Dialog
              open={confirmTerminal !== null}
              onOpenChange={(next) => {
                if (!next) setConfirmTerminal(null);
              }}
            >
              <DialogContent className="sm:max-w-md" data-testid="orders-bulk-confirm">
                <div dir="rtl">
                  <DialogTitle className="text-base font-bold text-[#8A2F2F]">
                    تأكيد إجراء لا رجعة فيه
                  </DialogTitle>
                  <DialogDescription className="mt-2 text-sm leading-7 text-[var(--codiq-text-secondary)]">
                    {confirmTerminal ? (
                      <>
                        سيُنقل{" "}
                        <span
                          data-testid="orders-bulk-confirm-count"
                          className="font-bold text-[#8A2F2F]"
                        >
                          {selectedVisible.length}
                        </span>{" "}
                        طلباً إلى «{statuses[confirmTerminal].label}». هذه حالة نهائية: لا يمكن
                        إرجاع الطلب منها إلى أي حالة أخرى، ولا يمكن التراجع عن هذا الإجراء من
                        اللوحة.
                      </>
                    ) : null}
                  </DialogDescription>
                  <div className="mt-5 flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      data-testid="orders-bulk-confirm-cancel"
                      onClick={() => setConfirmTerminal(null)}
                      className="rounded-xl"
                    >
                      تراجع
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      data-testid="orders-bulk-confirm-run"
                      disabled={bulkBusy}
                      onClick={() => void runBulkTransition()}
                      className="rounded-xl bg-[#A8433A] hover:bg-[#8E3730]"
                    >
                      تأكيد النقل النهائي
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
            {printKind && scope.kind === "merchant" ? (
              <OrderPrintSheet
                storeSlug={scope.storeSlug}
                orderIds={selectedVisible}
                kind={printKind}
                onClose={() => setPrintKind(null)}
              />
            ) : null}
            {overBulkLimit ? (
              <p className="mt-2 text-[11px] font-bold text-[var(--codiq-danger)]">
                الحد الأقصى {BULK_ORDER_LIMIT} طلباً في العملية الواحدة — قلّل التحديد.
              </p>
            ) : (
              <p className="mt-2 text-[11px] leading-5 text-[var(--codiq-text-muted)]">
                يُنفَّذ كل طلب على حدة عبر نفس آلة الحالات وحراسة الإصدار؛ الطلبات غير المؤهلة تُرفض
                وحدها من دون التأثير على البقية.
              </p>
            )}
            {bulkSummary ? (
              <div
                data-testid="orders-bulk-summary"
                className="mt-3 rounded-2xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3.5 py-3 text-xs leading-6 text-[#35577F]"
              >
                <p className="font-bold">
                  نُقل {bulkSummary.succeeded}، تعذّر {bulkSummary.failed} من أصل{" "}
                  {bulkSummary.requested}.
                </p>
                {bulkSummary.failed ? (
                  <ul className="mt-1.5 space-y-1">
                    {bulkSummary.results
                      .filter((result) => !result.ok)
                      .map((result) => (
                        <li key={result.orderId} className="text-[var(--codiq-danger-hover)]">
                          {result.orderNumber ?? result.orderId} —{" "}
                          {bulkFailureLabels[result.code] ?? result.message ?? result.code}
                        </li>
                      ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        <form onSubmit={applyFilters} className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <FilterField label="البحث برقم الطلب">
            <div className="relative">
              <Search className="absolute right-3 top-3 h-4 w-4 text-[var(--codiq-text-muted)]" />
              <input
                aria-label="البحث برقم الطلب"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="مثال: ORD-1001"
                className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] py-2.5 pr-9 pl-3 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)] focus:ring-4 focus:ring-[var(--codiq-accent)]/10"
              />
            </div>
          </FilterField>
          <FilterField label="من تاريخ">
            <input
              aria-label="من تاريخ"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              type="date"
              className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2.5 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
            />
          </FilterField>
          <FilterField label="إلى تاريخ">
            <input
              aria-label="إلى تاريخ"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              type="date"
              className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2.5 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
            />
          </FilterField>
          {scope.kind === "platform" ? (
            <>
              <FilterField label="معرّف المتجر">
                <input
                  aria-label="معرّف المتجر"
                  value={storeSlug}
                  onChange={(event) => setStoreSlug(event.target.value)}
                  placeholder="store-slug"
                  className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2.5 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
                />
              </FilterField>
              <FilterField label="معرّف التاجر">
                <input
                  aria-label="معرّف التاجر"
                  value={merchantId}
                  onChange={(event) => setMerchantId(event.target.value)}
                  placeholder="UUID"
                  className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2.5 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
                />
              </FilterField>
            </>
          ) : null}
          <FilterField label="الحالة">
            <select
              aria-label="الحالة"
              value={selectedStatus}
              onChange={(event) => setSelectedStatus(event.target.value as OrderStatus | "")}
              className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2.5 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
            >
              <option value="">كل الحالات</option>
              {Object.entries(statuses).map(([value, status]) => (
                <option key={value} value={value}>
                  {status.label}
                </option>
              ))}
            </select>
          </FilterField>
          <div className="flex items-end gap-2">
            <Button
              type="submit"
              className="rounded-xl bg-[var(--codiq-accent)] px-4 hover:bg-[var(--codiq-accent-hover)]"
            >
              تطبيق
            </Button>
            <Button type="button" variant="outline" onClick={clearFilters} className="rounded-xl">
              مسح
            </Button>
          </div>
        </form>
      </div>
      {failure ? (
        <Notice kind="error">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{failure}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void load()}
              className="border-[var(--codiq-danger-border)] text-[var(--codiq-danger-hover)]"
            >
              إعادة المحاولة
            </Button>
          </div>
        </Notice>
      ) : null}
      {loading ? (
        <LoadingCard />
      ) : visibleOrders.length ? (
        <div className="space-y-3">
          {visibleOrders.map((order) => (
            <article
              key={order.id}
              className="rounded-[22px] border border-[var(--codiq-border)] bg-[var(--codiq-surface)] p-4 shadow-sm transition hover:border-[#BED3EF] sm:p-5"
            >
              <div className="flex items-start gap-3">
                {scope.kind === "merchant" ? (
                  <input
                    type="checkbox"
                    data-testid={`order-select-${order.orderNumber}`}
                    aria-label={`تحديد الطلب ${order.orderNumber}`}
                    checked={selected.includes(order.id)}
                    onChange={() => toggleSelected(order.id)}
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--codiq-accent)]"
                  />
                ) : null}
                <button
                  type="button"
                  onClick={() => navigate(detailPath(scope, order.id))}
                  className="min-w-0 flex-1 text-right"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-[var(--codiq-text)]">{order.orderNumber}</p>
                        <StatusBadge status={order.status} />
                      </div>
                      <p className="mt-2 flex items-center gap-1.5 text-xs text-[var(--codiq-text-muted)]">
                        <UserRound className="h-3.5 w-3.5" />
                        {order.customerName}
                      </p>
                      {scope.kind === "platform" && order.store ? (
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--codiq-text-muted)]">
                          <Store className="h-3.5 w-3.5" />
                          {order.store.name} · {order.store.merchant?.businessName ?? ""}
                        </p>
                      ) : null}
                      {order.internalTags?.length ? (
                        <span
                          data-testid={`order-tags-${order.orderNumber}`}
                          className="mt-2 flex flex-wrap gap-1"
                        >
                          {order.internalTags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-[var(--codiq-neutral-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--codiq-text-secondary)]"
                            >
                              {tag}
                            </span>
                          ))}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-left">
                      <p className="font-bold text-[#253A58]">{formatAmount(order.totalIqd)}</p>
                      <p className="mt-1 flex items-center justify-end gap-1 text-[11px] text-[var(--codiq-text-muted)]">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {formatDate(order.createdAt)}
                      </p>
                    </div>
                  </div>
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-[24px] bg-[var(--codiq-surface)] p-8 text-center shadow-sm">
          <PackageOpen className="mx-auto h-7 w-7 text-[#9AA8BB]" />
          <p className="mt-3 font-bold text-[#465977]">لا توجد طلبات تطابق المرشحات الحالية.</p>
          <p className="mt-1 text-sm text-[var(--codiq-text-muted)]">
            {tagFilter
              ? `لا يحمل أي طلب في المتجر الوسم «${tagFilter}» مع بقية المرشحات — البحث يشمل كل طلبات المتجر لا الصفحة المعروضة.`
              : "يمكنك مسح المرشحات أو تجربة نطاق تاريخ مختلف."}
          </p>
        </div>
      )}
      {hasMore ? (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            disabled={loadingMore}
            onClick={() => void load(cursors, true)}
            className="rounded-xl border-[var(--codiq-border-strong)]"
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
    </section>
  );
}
