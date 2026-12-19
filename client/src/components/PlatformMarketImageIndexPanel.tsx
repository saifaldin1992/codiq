/**
 * «البحث بالصورة» — the owner sees how many market products have a visual
 * fingerprint and fingerprints the rest. New pictures are done on upload; this
 * catches a store listed later, a changed main picture, or a new model.
 */
import { useCallback, useEffect, useState } from "react";
import { CircleAlert, CircleCheck, LoaderCircle, ScanSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dashboardApi as call } from "@/lib/dashboard-api";
import { LOCALE } from "@/lib/locale";
import { LoadingSkeleton } from "@/components/ui/skeleton";

type Status = { model: string; indexed: number; pending: number };
type Run = Status & { indexedNow: number; failed: number };

export function PlatformMarketImageIndexPanel() {
  const [status, setStatus] = useState<Status | null>(null);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setStatus(await call<Status>("/api/platform/market/image-index"));
    } catch (error) {
      setFailure((error as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function run() {
    setRunning(true);
    try {
      const result = await call<Run>("/api/platform/market/image-index/run", {
        method: "POST",
        body: JSON.stringify({ limit: 200 }),
      });
      setStatus(result);
      setNotice(
        `فُهرس ${result.indexedNow.toLocaleString(LOCALE)} منتجاً${result.failed ? `، وتعذّر ${result.failed.toLocaleString(LOCALE)} (صورة لا تُقرأ)` : ""}.`
      );
      setFailure(null);
    } catch (error) {
      setFailure((error as Error).message);
      setNotice(null);
    } finally {
      setRunning(false);
    }
  }
  const total = status ? status.indexed + status.pending : 0;
  return (
    <div className="max-w-[760px] space-y-4" data-testid="platform-market-image-index">
      {failure ? (
        <p className="flex items-center gap-2 rounded-2xl bg-codiq-danger-soft px-4 py-3 text-sm font-semibold text-codiq-danger">
          <CircleAlert className="h-4 w-4" /> {failure}
        </p>
      ) : null}
      {notice ? (
        <p
          className="flex items-center gap-2 rounded-2xl bg-codiq-success-soft px-4 py-3 text-sm font-semibold text-codiq-success"
          data-testid="image-index-notice"
        >
          <CircleCheck className="h-4 w-4" /> {notice}
        </p>
      ) : null}
      <section className="space-y-3 rounded-[24px] border border-codiq-border bg-codiq-surface p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-black text-codiq-text">
          <ScanSearch className="h-5 w-5 text-codiq-accent" /> فهرس البحث بالصورة
        </h2>
        <p className="text-xs text-codiq-text-secondary">
          لكلّ منتج معروض في السوق «بصمة» لصورته الرئيسيّة (الألوان والنقشة والشكل) يقارنها البحث
          بصورة المتسوّق. تُحسب عند رفع الصورة؛ هنا ما فاتها.
        </p>
        {!status ? <LoadingSkeleton /> : (
          <dl className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl bg-codiq-surface-sunken p-3">
              <dt className="text-[11px] text-codiq-text-muted">مفهرسة</dt>
              <dd
                className="text-lg font-black text-codiq-text"
                data-testid="image-index-indexed"
              >
                {status.indexed.toLocaleString(LOCALE)}
              </dd>
            </div>
            <div className="rounded-2xl bg-codiq-surface-sunken p-3">
              <dt className="text-[11px] text-codiq-text-muted">بانتظار الفهرسة</dt>
              <dd
                className="text-lg font-black text-codiq-text"
                data-testid="image-index-pending"
              >
                {status.pending.toLocaleString(LOCALE)}
              </dd>
            </div>
            <div className="rounded-2xl bg-codiq-surface-sunken p-3">
              <dt className="text-[11px] text-codiq-text-muted">التغطية</dt>
              <dd className="text-lg font-black text-codiq-text">
                {total ? Math.round((status.indexed / total) * 100).toLocaleString(LOCALE) : "—"}٪
              </dd>
            </div>
          </dl>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            onClick={() => void run()}
            disabled={running || !status?.pending}
            data-testid="image-index-run"
          >
            {running ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null} فهرسة ٢٠٠ منتج
          </Button>
          {status ? (
            <span className="text-[11px] text-codiq-text-muted">
              النموذج: {status.model}
            </span>
          ) : null}
        </div>
      </section>
    </div>
  );
}
