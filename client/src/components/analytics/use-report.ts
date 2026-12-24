/**
 * One report: the days it covers and what the server answered for them. ق-494: asking again moves
 * the end of the days to now, so an order that came meanwhile is in it, and the answer to an older
 * question never replaces the newer one's.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { CouponUsageAnswer } from "@/components/coupons/usage-report";
import type { CustomersSummary } from "@/components/customers/activity";
import { useLatestOnly } from "@/hooks/useLatestRequest";
import { t } from "@/i18n";
import { dashboardApi, DashboardApiError, failureText } from "@/lib/dashboard-api";
import type { FunnelRow, Interval, SeriesBucket, Summary, TopProduct, TopSort } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

function rangeUpToNow(days: number) {
  const to = new Date();
  const from = new Date(to.valueOf() - days * DAY_MS);
  return new URLSearchParams({ from: from.toISOString(), to: to.toISOString() }).toString();
}

type Asked = { base: string; range: string; interval: Interval; topSort: TopSort };

async function read({ base, range, interval, topSort }: Asked, withCoupons: boolean) {
  const [summary, series, top, funnel, customers, coupons] = await Promise.all([
    dashboardApi<{ summary: Summary }>(`${base}/summary?${range}`),
    dashboardApi<{ series: SeriesBucket[] }>(`${base}/sales-series?${range}&interval=${interval}`),
    dashboardApi<{ products: TopProduct[] }>(`${base}/top-products?${range}&by=${topSort}`),
    dashboardApi<{ funnel: FunnelRow[] }>(`${base}/status-funnel?${range}`),
    dashboardApi<{ customers: CustomersSummary }>(`${base}/customers`),
    withCoupons ? dashboardApi<CouponUsageAnswer>(`${base}/coupons`) : null,
  ]);
  const shown = { summary: summary.summary, series: series.series, top: top.products };
  return { ...shown, funnel: funnel.funnel, customers: customers.customers, coupons, interval };
}

type Report = Awaited<ReturnType<typeof read>>;

const why = (error: unknown) =>
  error instanceof DashboardApiError && error.code === "STAFF_PERMISSION_DENIED"
    ? t("analytics.notYours")
    : failureText(error, t("analytics.failed"));

export function useReport(storeSlug: string | undefined, withCoupons: boolean) {
  const [days, setDays] = useState(30);
  const [asked, setAsked] = useState(0);
  const [interval, setInterval] = useState<Interval>("day");
  const [topSort, setTopSort] = useState<TopSort>("revenue");
  const [report, setReport] = useState<Report | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useLatestOnly();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `asked` is a press on «تحديث»
  const range = useMemo(() => rangeUpToNow(days), [days, asked]);
  const load = useCallback(async () => {
    if (!storeSlug) return;
    const base = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/marketing/analytics`;
    setLoading(true);
    try {
      setReport(await latest(read({ base, range, interval, topSort }, withCoupons)));
      setFailure(null);
    } catch (error) {
      setReport(null); // the numbers of other days do not stay under these
      setFailure(why(error));
    }
    setLoading(false);
  }, [storeSlug, range, interval, topSort, withCoupons, latest]);
  useEffect(() => {
    void load();
  }, [load]);
  const choices = { days, setDays, interval, setInterval, topSort, setTopSort };
  const refresh = () => setAsked((count) => count + 1);
  return { ...choices, range, report, failure, loading, refresh };
}
