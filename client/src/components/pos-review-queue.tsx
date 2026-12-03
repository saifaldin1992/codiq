/**
 * What the POS panel's cards share: the date and number formats, the error
 * reader, and the review-queue hook behind the shortfall and price-deviation
 * queues — paged (20-2: a queue capped at 200 with no page 2 buried its oldest rows).
 */
import { useCallback, useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

const when = new Intl.DateTimeFormat("ar-IQ", { dateStyle: "medium", timeStyle: "short" });
export const count = new Intl.NumberFormat("ar-IQ");

export function formatWhen(value: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? "—" : when.format(parsed);
}

export async function readError(response: Response): Promise<string> {
  const body = await response.json().catch(() => null);
  return body?.error?.message ?? `فشل الطلب (${response.status})`;
}

/**
 * A POS review queue — shortfalls, price deviations: one paged list the server
 * owns, and a «reviewed» action after which the list is RELOADED rather than
 * spliced, so the screen always shows what the queue actually holds. With
 * `hideOn403`, a 403 sets `forbidden` instead of an error, for the caller to hide.
 */
async function postReviewed(url: string) {
  const response = await fetch(url, { method: "POST", credentials: "same-origin" });
  if (!response.ok) throw new Error(await readError(response));
}

export function useReviewQueue<T>(storeSlug: string, path: string, key: string, hideOn403 = false) {
  const base = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/pos/${path}`;
  const [rows, setRows] = useState<T[] | null>(null);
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
        const response = await fetch(`${base}?${query.toString()}`, { credentials: "same-origin" });
        if (hideOn403 && response.status === 403) {
          setForbidden(true);
          return;
        }
        if (!response.ok) throw new Error(await readError(response));
        const body = await response.json();
        const page = (body[key] ?? []) as T[];
        setRows((current) => (cursor ? [...(current ?? []), ...page] : page));
        setNextCursor(body.nextCursor ?? null);
        setFailure(null);
      } catch (error) {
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
      await postReviewed(`${base}/${encodeURIComponent(id)}/review`);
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
  return { rows, failure, forbidden, busy, review, more };
}

export function ReviewedButton(props: { busy: boolean; testId: string; onClick: () => void }) {
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={props.busy}
      data-testid={props.testId}
      className="shrink-0 rounded-xl"
      onClick={props.onClick}
    >
      {props.busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "علّمه مُراجَعاً"}
    </Button>
  );
}
