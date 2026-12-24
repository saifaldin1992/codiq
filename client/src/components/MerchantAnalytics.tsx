/**
 * codiq phase 20B-2 — merchant analytics «التقارير» (D-09).
 * Read-only aggregates from the analytics endpoints (orders.view), rendered
 * with hand-rolled SVG charts only — no chart library before phase 21
 * (approved decision §8.13) and no caching (§8.14). The same component serves
 * «الطلبات ← التقارير» and «التسويق ← التقارير»; the marketing variant adds the
 * coupons-usage tab whose counts follow the status-filtered consuming
 * definition of coupon.service.ts.
 */
import "@/i18n/for-analytics"; // first: its words
import {
  BarChart3,
  ClipboardList,
  PackageSearch,
  RefreshCw,
  Store,
  TrendingUp,
  UserPlus,
  UsersRound,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProfitCard } from "@/components/ProfitCard";
import { SeriesChart } from "@/components/analytics/series-chart";
import type { FunnelRow, Interval } from "@/components/analytics/types";
import { useReport } from "@/components/analytics/use-report";
import { summaryTiles } from "@/components/customers/activity";
import { CouponUsageReport } from "@/components/coupons/usage-report";
import { orderStatusWord } from "@/i18n/ar-order-status";
import { iqd, numberFormat as number } from "@/lib/locale";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { Notice } from "@/components/ui/notice";
import { SectionLabel } from "@/components/ui/section-label";
import { IconTile } from "@/components/ui/icon-tile";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";

const RANGE_PRESETS = [
  { days: 7, label: "٧ أيام" },
  { days: 30, label: "٣٠ يوماً" },
  { days: 90, label: "٩٠ يوماً" },
] as const;
const INTERVAL_LABELS: Record<Interval, string> = { day: "يومي", week: "أسبوعي", month: "شهري" };

function FunnelBars({ funnel }: { funnel: FunnelRow[] }) {
  const max = Math.max(...funnel.map((row) => row.count), 1);
  return (
    <div className="space-y-2.5">
      {funnel.map((row) => (
        <div key={row.status} className="flex items-center gap-3">
          <span className="w-24 shrink-0 text-xs font-bold text-codiq-text-secondary">
            {orderStatusWord[row.status] ?? row.status}
          </span>
          <div
            className="h-6 flex-1 overflow-hidden rounded-full bg-codiq-neutral-soft"
            dir="ltr"
          >
            <div
              className="h-full rounded-full bg-codiq-accent/80 transition-all"
              style={{
                width: `${Math.max((row.count / max) * 100, row.count > 0 ? 3 : 0)}%`,
                marginLeft: "auto",
              }}
            />
          </div>
          <span className="w-14 shrink-0 text-left text-sm font-bold text-codiq-text" dir="ltr">
            {number.format(row.count)}
          </span>
        </div>
      ))}
    </div>
  );
}

function StatCard({
  testId,
  label,
  value,
  hint,
  icon: Icon,
}: {
  testId: string;
  label: string;
  value: string;
  hint: string;
  icon: typeof Wallet;
}) {
  return (
    <Card data-testid={`analytics-stat-${testId}`}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-codiq-text-secondary">{label}</p>
        <IconTile icon={Icon} size="sm" />
      </div>
      <p className="mt-3 font-display text-2xl font-extrabold text-codiq-text">{value}</p>
      <p className="mt-2 text-[11px] leading-5 text-codiq-text-muted">{hint}</p>
    </Card>
  );
}

export function MerchantAnalytics({
  storeSlug,
  showCoupons = false,
}: {
  storeSlug?: string;
  showCoupons?: boolean;
}) {
  const { report, days, interval, topSort, range, failure, loading, ...view } = useReport(
    storeSlug,
    showCoupons
  );
  const summary = report?.summary;

  if (!storeSlug) {
    return (
      <Notice tone="danger">اختر متجراً عبر مبدّل المتاجر قبل عرض التقارير.</Notice>
    );
  }

  return (
    <div className="max-w-[1030px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionLabel icon={BarChart3}>
          الإيراد من الطلبات المكتملة، بعد طرح المرتجعات
        </SectionLabel>
        <div className="flex items-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            {RANGE_PRESETS.map((preset) => (
              <Chip on={days === preset.days}
                key={preset.days}
                data-testid={`analytics-range-${preset.days}`}
                onClick={() => view.setDays(preset.days)}
              >
                {preset.label}
              </Chip>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="analytics-refresh"
            onClick={view.refresh}
          >
            <RefreshCw className="ml-1 h-3.5 w-3.5" />
            تحديث
          </Button>
        </div>
      </div>

      <Notice tone="danger">{failure}</Notice>
      {loading && !report ? (
        <LoadingSkeleton label="جارٍ تجميع أرقام المتجر…" boxed />
      ) : null}

      {summary ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            testId="revenue"
            label="الإيراد المحقق"
            value={iqd(summary.revenue.revenueIqd)}
            hint={`الصافي: ${number.format(summary.revenue.completedOrders)} إتمام − ${number.format(summary.revenue.reversedOrders)} عكس إرجاع.`}
            icon={Wallet}
          />
          <StatCard
            testId="orders"
            label="عدد الطلبات"
            value={number.format(summary.ordersCount)}
            hint="كل الطلبات المنشأة ضمن المدة، بكل الحالات."
            icon={ClipboardList}
          />
          <StatCard
            testId="aov"
            label="متوسط قيمة الطلب"
            value={iqd(summary.averageOrderValueIqd)}
            hint="الإيراد المحقق ÷ صافي الطلبات المكتملة."
            icon={TrendingUp}
          />
          <StatCard
            testId="new-customers"
            label="زبائن جدد"
            value={number.format(summary.newCustomers)}
            hint="حسابات زبائن سُجلت ضمن المدة المحددة."
            icon={UserPlus}
          />
          {summary.pos && (summary.pos.completedSales > 0 || summary.pos.returnedSales > 0) && (
            <StatCard
              testId="pos-takings"
              label="مبيعات المحل (كاشير)"
              value={iqd(summary.pos.takingsIqd)}
              hint={`${number.format(summary.pos.completedSales)} بيعة نقدية${summary.pos.returnedSales > 0 ? ` − ${number.format(summary.pos.returnedSales)} إرجاع` : ""} · بلا عمولة، ولا تُحسب من حصة الباقة.`}
              icon={Store}
            />
          )}
        </div>
      ) : null}
      {storeSlug ? <ProfitCard storeSlug={storeSlug} range={range} /> : null}
      <Card look="xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-codiq-text">الطلبات الواردة</h2>
            <p className="mt-1 text-xs text-codiq-text-muted">
              قيمة الطلبات يوم وصولها وعددها، بلا الملغاة — لا الإيراد (البطاقات أعلاه).
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(INTERVAL_LABELS) as Interval[]).map((key) => (
              <Chip on={interval === key}
                key={key}
                data-testid={`analytics-interval-${key}`}
                onClick={() => view.setInterval(key)}
              >
                {INTERVAL_LABELS[key]}
              </Chip>
            ))}
          </div>
        </div>
        {report ? <SeriesChart series={report.series} interval={report.interval} /> : null}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Card look="xl">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-bold text-codiq-text">
              <PackageSearch className="h-4.5 w-4.5 text-codiq-accent" /> الأكثر مبيعاً
              (حسب الخيار)
            </h2>
            <div className="flex flex-wrap gap-1.5">
              <Chip on={topSort === "revenue"}
                data-testid="analytics-top-revenue"
                onClick={() => view.setTopSort("revenue")}
              >
                بالإيراد
              </Chip>
              <Chip on={topSort === "units"}
                data-testid="analytics-top-units"
                onClick={() => view.setTopSort("units")}
              >
                بالوحدات
              </Chip>
            </div>
          </div>
          {report?.top.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead>
                  <tr className="text-[11px] font-bold text-codiq-text-muted">
                    <th className="pb-2 pl-3">المنتج</th>
                    <th className="pb-2 pl-3">الوحدات</th>
                    <th className="pb-2">الإيراد</th>
                  </tr>
                </thead>
                <tbody>
                  {report.top.map((product) => (
                    <tr
                      key={`${product.productId}-${product.variantId}`}
                      className="border-t border-codiq-neutral-soft"
                    >
                      <td className="py-2.5 pl-3 font-semibold text-codiq-text">
                        {product.productName}
                        {product.variantName && product.variantName !== product.productName ? (
                          <Badge tone="accent" size="sm" className="mr-1.5">
                            {product.variantName}
                          </Badge>
                        ) : null}
                        {product.sku ? (
                          <bdi className="block text-xs font-normal text-codiq-text-muted">
                            {product.sku}
                          </bdi>
                        ) : null}
                      </td>
                      <td className="py-2.5 pl-3 font-bold text-codiq-text">
                        {number.format(product.units)}
                      </td>
                      <td className="whitespace-nowrap py-2.5 font-bold text-codiq-text">
                        {iqd(product.revenueIqd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : report ? (
            <p className="rounded-2xl bg-codiq-surface-sunken px-4 py-6 text-center text-sm text-codiq-text-muted">
              لا مبيعات منتجات ضمن المدة بعد.
            </p>
          ) : null}
        </Card>

        <Card look="xl">
          <h2 className="mb-4 font-bold text-codiq-text">أين وصلت الطلبات (ضمن المدة)</h2>
          {report ? (
            <FunnelBars funnel={report.funnel.filter((row) => orderStatusWord[row.status])} />
          ) : null}
          {report ? (
            <div className="mt-5 grid grid-cols-2 gap-2 border-t border-codiq-neutral-soft pt-4 sm:grid-cols-3">
              {summaryTiles(report.customers).map((entry) => (
                <div
                  key={entry.label}
                  className="rounded-xl bg-codiq-surface-sunken px-3 py-2.5 text-center"
                >
                  <p className="text-[11px] font-semibold text-codiq-text-muted">
                    <UsersRound className="ml-1 inline h-3 w-3" />
                    {entry.label}
                  </p>
                  <p className="mt-1 text-lg font-bold text-codiq-text">
                    {number.format(entry.value)}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </Card>
      </div>

      {report?.coupons ? <CouponUsageReport usage={report.coupons} /> : null}
    </div>
  );
}
