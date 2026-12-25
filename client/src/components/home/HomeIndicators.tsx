import { DateRangeForm, PickBothDays } from "@/components/home/DateRangeForm";
import { PeriodIndicators } from "@/components/home/PeriodIndicators";
import { Card } from "@/components/ui/card";
import { iqd, numberFormat as number } from "@/lib/locale";
import { BestSellers, LowStock, MostViewed } from "./HomeProducts";
import { orderStatusWord } from "@/i18n/ar-order-status";
import { Bars, Panel, PAYMENT_LABEL } from "./kit";
import { type HomeView, rangeQuery } from "./merchant-home";

/** The key indicators, over the days chosen. */
export function HomeIndicators({ view }: { view: HomeView }) {
  const { loading, from, to, setFrom, setTo, load, storeSlug, home } = view;
  const query = rangeQuery(from, to);
  return (
    <Card as="section" data-testid="home-indicators">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-codiq-text">مؤشرات رئيسية</h2>
          <p className="text-[11px] text-codiq-text-muted">
            {loading ? "جارٍ التحديث…" : "طلبات المتجر الإلكترونية في المدى المختار — لا الكاشير."}
          </p>
        </div>
        <DateRangeForm {...{ from, to, setFrom, setTo }} submit={() => void load()} />
      </div>
      {query ? <PeriodIndicators storeSlug={storeSlug} query={query} /> : <PickBothDays />}
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <Panel
          title="الطلبات حسب الحالة"
          hint="عدد الطلبات وقيمتها في هذه الفترة."
          testId="home-by-status"
        >
          <Bars
            rows={home.byStatus.map((row) => ({
              label: orderStatusWord[row.status] ?? row.status,
              count: row.count,
              hint: iqd(row.totalIqd),
            }))}
            empty="لا طلبات في هذه الفترة."
          />
        </Panel>
        <Panel
          title="الطلبات حسب طريقة الدفع"
          hint="الطلبات الحقيقية فقط — بلا الملغى والمرفوض."
          testId="home-by-payment"
        >
          <Bars
            rows={home.byPaymentMethod.map((row) => ({
              label: PAYMENT_LABEL[row.code] ?? row.code,
              count: row.count,
              hint: iqd(row.totalIqd),
            }))}
            empty="لا بيانات لهذه الفترة."
          />
        </Panel>
        <OrdersByHour view={view} />
        <BestSellers view={view} />
        <MostViewed view={view} />
        <LowStock view={view} />
      </div>
    </Card>
  );
}

function OrdersByHour({ view: { home, hourMax } }: { view: HomeView }) {
  return (
    <Panel
      title="الطلبات حسب الساعة"
      hint="كل عمود = ساعة من اليوم بتوقيت بغداد."
      testId="home-by-hour"
    >
      <div>
        <div className="flex h-28 items-end gap-[3px]" role="img" aria-label="الطلبات حسب الساعة">
          {home.byHour.map((row) => (
            <div
              key={row.hour}
              title={`${String(row.hour).padStart(2, "0")}:00 · ${number.format(row.count)}`}
              className="flex-1 rounded-t bg-codiq-accent"
              style={{
                height: `${Math.max(row.count ? 8 : 2, (row.count / hourMax) * 100)}%`,
                opacity: row.count ? 1 : 0.25,
              }}
            />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-codiq-text-muted" dir="ltr">
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>23:00</span>
        </div>
      </div>
    </Panel>
  );
}
