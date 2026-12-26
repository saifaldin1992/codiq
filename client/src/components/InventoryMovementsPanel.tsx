/**
 * ق-176 — «حركة المخزون»: what changed, by how much, and why.
 *
 * The movement log had thirteen writers and no reader. The delete-confirm
 * sheet promised merchants it was kept forever, and it was — behind no door.
 * This lists it newest-first, narrows to one product when asked, and shows the
 * snapshot name and SKU the row carries, so a movement stays legible after the
 * product it belonged to is gone.
 */
import "@/i18n/for-store-desk";
import { Notice } from "@/components/ui/notice";
import { StockRecordName } from "@/components/StockRecordName";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { t } from "@/i18n";
import { useCallback, useEffect, useState } from "react";
import { useSettled } from "@/hooks/usePagedRows";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { ArrowDownRight, ArrowUpRight, History } from "lucide-react";
import { DashboardApiError as ApiError, dashboardFetch } from "@/lib/dashboard-api";
import { LOCALE, dateTimeFormat as dateTime } from "@/lib/locale";
import { LoadingLine } from "@/components/ui/loading-line";
import { TextField } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { arMovementReasons } from "@/i18n/ar-movement-reasons";

type Movement = {
  id: string;
  productId: string | null;
  variantId: string | null;
  delta: number;
  reason: string;
  productName: string;
  productSku: string;
  variantName: string | null;
  variantSku: string | null;
  createdAt: string;
  by: { kind: string; name: string | null } | null;
};

/** Who changed it by hand; a sale has no name beside it. */
const whose = ({ by }: Movement) => {
  if (!by) return "";
  const gone = by.kind === "merchant" ? "movements.owner" : "movements.former";
  return ` · ${by.name ?? t(gone)}`;
};

const numberFormat = new Intl.NumberFormat(LOCALE, { signDisplay: "always" });

const api = <T,>(url: string, init?: RequestInit) =>
  dashboardFetch<T>(url, init, "تعذر تحميل حركة المخزون.");

export function InventoryMovementsPanel({ storeSlug }: { storeSlug: string }) {
  const [rows, setRows] = useState<Movement[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const query = useSettled(typed);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const base = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/inventory/movements`;

  const beginRequest = useLatestRequest();
  const loadPage = useCallback(
    async (after: string | null, filter: string) => {
      const isCurrent = beginRequest();
      setBusy(true);
      setFailure(null);
      try {
        const asked = new URLSearchParams({ limit: "25" });
        if (filter) asked.set("q", filter);
        if (after) asked.set("cursor", after);
        const result = await api<{ movements: Movement[]; nextCursor: string | null }>(
          `${base}?${asked.toString()}`
        );
        if (!isCurrent()) return;
        setRows((previous) =>
          after ? (previous ?? []).concat(result.movements) : result.movements
        );
        setCursor(result.nextCursor);
      } catch (error) {
        if (!isCurrent()) return;
        setFailure(error instanceof ApiError ? error.message : "تعذر تحميل حركة المخزون.");
      } finally {
        if (isCurrent()) setBusy(false);
      }
    },
    [base, beginRequest]
  );

  useEffect(() => {
    void loadPage(null, query);
  }, [loadPage, query]);

  return (
    <Card as="section" look="lg line" data-testid="inventory-movements">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-black text-codiq-text">
            <History className="h-5 w-5 text-codiq-accent" />
            حركة المخزون
          </h2>
          <p className="mt-1 text-xs leading-5 text-codiq-text-muted">
            كل زيادة ونقصان، وسببه. يبقى السجل حتى بعد حذف المنتج.
          </p>
        </div>
        <TextField
          className="w-full sm:w-64"
          aria-label={t("fieldName.movementsProduct")}
          placeholder={t("movements.search")}
          data-testid="inventory-movements-filter"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
      </div>

      <Notice tone="danger" className="mt-4">
        {failure}
      </Notice>
      {rows === null && !failure ? <LoadingLine className="mt-4" /> : null}
      {rows?.length === 0 ? (
        <p className="mt-4 text-sm text-codiq-text-muted">
          {t(query ? "movements.none" : "movements.empty")}
        </p>
      ) : null}

      {rows?.length ? (
        <ul className="mt-4 divide-y divide-codiq-border" data-testid="inventory-movements-list">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-start justify-between gap-3 py-3"
              data-testid="inventory-movement"
            >
              <div className="min-w-0">
                <StockRecordName
                  name={row.productName}
                  variant={row.variantName}
                  sku={row.variantSku ?? row.productSku}
                />
                <p className="mt-0.5 text-xs leading-5 text-codiq-text-secondary">
                  {Object.hasOwn(arMovementReasons, row.reason)
                    ? arMovementReasons[row.reason]
                    : row.reason}
                </p>
                <p className="mt-0.5 text-[11px] text-codiq-text-muted">
                  {dateTime.format(new Date(row.createdAt))}
                  {whose(row)}
                </p>
              </div>
              <Badge tone={row.delta < 0 ? "danger" : "success"} dir="ltr">
                {row.delta < 0 ? (
                  <ArrowDownRight className="h-3.5 w-3.5" />
                ) : (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                )}
                {numberFormat.format(row.delta)}
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}

      <LoadMoreButton
        cursor={cursor}
        busy={busy}
        onLoad={(after) => void loadPage(after, query)}
        testId="inventory-movements-more"
      />
    </Card>
  );
}
