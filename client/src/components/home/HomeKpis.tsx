import { Banknote, BarChart3, ShoppingBag, Users } from "lucide-react";
import { iqd, numberFormat as number } from "@/lib/locale";
import { Delta, Kpi } from "./kit";
import type { HomeView } from "./merchant-home";

/** Four headline numbers of today, each beside yesterday's. */
export function HomeKpis({ view: { today, yesterday } }: { view: HomeView }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <Kpi testId="kpi-sales" label="المبيعات" value={iqd(today.salesIqd)} icon={Banknote}>
        <Delta today={today.salesIqd} yesterday={yesterday.salesIqd} />
      </Kpi>
      <Kpi
        testId="kpi-orders"
        label="الطلبات"
        value={number.format(today.ordersCount)}
        icon={ShoppingBag}
      >
        <Delta today={today.ordersCount} yesterday={yesterday.ordersCount} />
      </Kpi>
      <Kpi testId="kpi-visitors" label="الزوار" value={number.format(today.visitors)} icon={Users}>
        <Delta today={today.visitors} yesterday={yesterday.visitors} />
        <p className="mt-1 text-[10px] text-codiq-text-muted">
          زوار فريدون تقريبياً؛ {number.format(today.visits)} زيارة اليوم.
        </p>
      </Kpi>
      <Kpi
        testId="kpi-conversion"
        label="معدل التحويل"
        value={today.conversionPct === null ? "—" : `${number.format(today.conversionPct)}٪`}
        icon={BarChart3}
      >
        {today.conversionPct === null ? (
          <span className="text-[11px] font-semibold text-codiq-text-muted">
            لا زوار بعد لحساب النسبة
          </span>
        ) : (
          <Delta today={today.conversionPct} yesterday={yesterday.conversionPct ?? 0} />
        )}
      </Kpi>
    </div>
  );
}
