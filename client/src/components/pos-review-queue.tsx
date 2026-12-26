/**
 * What the POS panel's cards share: the date and number formats, the error
 * reader, and the review-queue hook behind the shortfall and price-deviation
 * queues — paged (20-2: a queue capped at 200 with no page 2 buried its oldest rows).
 */
import { useCallback, useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dashboardApi, DashboardApiError } from "@/lib/dashboard-api";
import { LOCALE, dateTimeFormat as when } from "@/lib/locale";

export const count = new Intl.NumberFormat(LOCALE);

export function formatWhen(value: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? "—" : when.format(parsed);
}

/**
 * A POS review queue — shortfalls, price deviations: one paged list the server
 * owns, and a «reviewed» action after which the list is RELOADED rather than
 * spliced, so the screen always shows what the queue actually holds. With
 * `hideOn403`, a 403 sets `forbidden` instead of an error, for the caller to hide.
 */
export function useReviewQueue<T>(storeSlug: string, path: string, key: string, hideOn403 = false) {
  const base = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/pos/${path}`;
  const [rows, setRows] = useState<T[] | null>(null);
  const [first, setFirst] = useState<Record<string, unknown> | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(
    async (cursor?: string) => {
      if (cursor) setLoadingMore(true);
      try {
        const query = new URLSearchParams({ limit: "50" });
        if (cursor) query.set("cursor", cursor);
        const body = await dashboardApi<Record<string, unknown>>(`${base}?${query.toString()}`);
        const page = (body[key] ?? []) as T[];
        setRows((current) => (cursor ? [...(current ?? []), ...page] : page));
        if (!cursor) setFirst(body);
        setNextCursor((body.nextCursor as string | null) ?? null);
        setFailure(null);
      } catch (error) {
        if (hideOn403 && (error as DashboardApiError).status === 403) return setForbidden(true);
        if (!cursor) setRows(null);
        setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
      } finally {
        setLoadingMore(false);
      }
    },
    [base, key, hideOn403]
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function review(id: string) {
    setBusy(id);
    setFailure(null);
    try {
      await dashboardApi(`${base}/${encodeURIComponent(id)}/review`, { method: "POST" });
      await load();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    } finally {
      setBusy(null);
    }
  }

  const more = {
    cursor: nextCursor,
    busy: loadingMore,
    onLoad: (cursor: string) => void load(cursor),
  };
  return { rows, first, failure, forbidden, busy, review, more };
}

export function ReviewedButton(props: { busy: boolean; testId: string; onClick: () => void }) {
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={props.busy}
      data-testid={props.testId}
      className="shrink-0"
      onClick={props.onClick}
    >
      {props.busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "علّمه مُراجَعاً"}
    </Button>
  );
}
