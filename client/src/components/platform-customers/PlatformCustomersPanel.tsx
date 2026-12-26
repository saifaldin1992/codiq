/**
 * و-2 / و-3 (ق-366) — «زبائن المنصّة»: every phone that entered the platform, newest first, with
 * its internal number (the one identity across stores), how many stores and orders it has, and
 * whether it holds a market account. A search by phone or internal number, a CSV of the same
 * rows, and a row's internal number opens it in full.
 */
import "@/i18n/for-platform-customers"; // first: its words
import { useCallback, useEffect, useState } from "react";
import { Download, Search } from "lucide-react";
import { t } from "@/i18n";
import { dayFormat, numberFormat } from "@/lib/locale";
import {
  platformCustomers,
  platformCustomersExportHref,
  type PlatformCustomerPage,
} from "@/lib/platform-customers";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { CustomerIdentityView } from "./CustomerIdentityView";
import { FreeNumber } from "./FreeNumber";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { Button, buttonLook } from "@/components/ui/button";
const COLUMNS = [
  "phone",
  "internalId",
  "stores",
  "orders",
  "market",
  "firstSeen",
  "lastOrder",
] as const;
const day = (value: string | null) =>
  value ? dayFormat.format(new Date(value)) : t("platformCustomers.none");

/** Page one for each search, then each «تحميل المزيد» appends the page after the cursor. */
function useCustomers(query: string) {
  const [data, setData] = useState<PlatformCustomerPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reads, setReads] = useState(0);
  useEffect(() => {
    let live = true;
    setFailed(false);
    setData(null);
    platformCustomers(query, null)
      .then((answer) => live && setData(answer))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [query, reads]);
  const loadMore = useCallback(
    (cursor: string) => {
      setBusy(true);
      platformCustomers(query, cursor)
        .then((answer) =>
          setData((shown) =>
            shown ? { ...answer, customers: [...shown.customers, ...answer.customers] } : answer
          )
        )
        .catch(() => setFailed(true))
        .finally(() => setBusy(false));
    },
    [query]
  );
  return { data, failed, busy, loadMore, reload: () => setReads((now) => now + 1) };
}

function CustomersTable({
  data,
  onOpen,
  onFreed,
}: {
  data: PlatformCustomerPage;
  onOpen: (internalId: string) => void;
  onFreed: () => void;
}) {
  if (!data.customers.length)
    return <p className="text-sm text-codiq-text-muted">{t("platformCustomers.empty")}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-start text-sm" data-testid="customers-table">
        <thead>
          <tr className="border-b border-codiq-border text-xs text-codiq-text-muted">
            {COLUMNS.map((column) => (
              <th key={column} className="px-2 py-2 text-start font-bold">
                {t(`platformCustomers.col.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.customers.map((row) => (
            <tr key={row.phone} data-testid="customer-row" className="border-b border-codiq-border">
              <td className="px-2 py-2 font-bold" dir="ltr">
                {row.phone}
              </td>
              <td className="px-2 py-2">
                {row.internalId ? (
                  <Button
                    variant="text"
                    type="button"
                    data-testid="customer-open"
                    onClick={() => onOpen(row.internalId!)}
                    className="font-mono underline"
                    dir="ltr"
                  >
                    {row.internalId.slice(0, 8)}
                  </Button>
                ) : (
                  <span className="text-xs text-codiq-text-muted">
                    {t("platformCustomers.noInternal")}
                  </span>
                )}
              </td>
              <td className="px-2 py-2">{numberFormat.format(row.stores)}</td>
              <td className="px-2 py-2">{numberFormat.format(row.orders)}</td>
              <td className="px-2 py-2">
                {t(row.marketAccount ? "platformCustomers.yes" : "platformCustomers.no")}{" "}
                {row.numberFreeable ? <FreeNumber phone={row.phone} onFreed={onFreed} /> : null}
              </td>
              <td className="px-2 py-2">{day(row.firstSeenAt)}</td>
              <td className="px-2 py-2">{day(row.lastOrderAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The search box, its button, and the export of what it finds. */
function SearchBar(props: {
  query: string;
  draft: string;
  setDraft: (value: string) => void;
  onSearch: (value: string) => void;
}) {
  const { query, draft, setDraft, onSearch } = props;
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(draft);
      }}
    >
      <TextField
        data-testid="customers-search"
        aria-label={t("platformCustomers.search")}
        placeholder={t("platformCustomers.search")}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        className="max-w-sm"
      />
      <Button variant="outline" size="sm" type="submit">
        <Search className="h-4 w-4" aria-hidden="true" />
        {t("platformCustomers.searchButton")}
      </Button>
      <a
        data-testid="customers-export"
        href={platformCustomersExportHref(query)}
        className={buttonLook({ variant: "outline", size: "sm" })}
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        {t("platformCustomers.export")}
      </a>
    </form>
  );
}

export function PlatformCustomersPanel() {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const { data, failed, busy, loadMore, reload } = useCustomers(query);
  if (openId) return <CustomerIdentityView internalId={openId} onBack={() => setOpenId(null)} />;
  return (
    <Card as="section" look="lg line" data-testid="platform-customers" className="space-y-4">
      <h2 className="text-lg font-bold text-codiq-text">{t("platformCustomers.title")}</h2>
      <p className="text-sm leading-7 text-codiq-text-muted">{t("platformCustomers.intro")}</p>
      <SearchBar query={query} draft={draft} setDraft={setDraft} onSearch={setQuery} />
      {failed ? (
        <p role="alert" className="text-sm text-codiq-danger">
          {t("platformCustomers.failed")}
        </p>
      ) : null}
      {data ? (
        <>
          <p data-testid="customers-total" className="text-xs font-bold text-codiq-text-muted">
            {t("platformCustomers.total", { count: numberFormat.format(data.total) })}
          </p>
          <CustomersTable data={data} onOpen={setOpenId} onFreed={reload} />
          <LoadMoreButton
            cursor={data.nextCursor}
            busy={busy}
            onLoad={loadMore}
            testId="customers-more"
          />
        </>
      ) : null}
    </Card>
  );
}
