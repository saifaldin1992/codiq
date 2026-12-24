import { AlertTriangle, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { iqd, numberFormat as number } from "@/lib/locale";
import { Panel } from "./kit";
import type { HomeView } from "./merchant-home";

export function BestSellers({ view: { home, navigate, dashboard } }: { view: HomeView }) {
  return (
    <Panel title="الأكثر مبيعاً" hint="الوحدات المباعة في هذه الفترة." testId="home-top-products">
      {home.topProducts.length ? (
        <ol className="space-y-2 text-xs">
          {home.topProducts.map((row, index) => (
            <li key={row.productId ?? index} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-codiq-neutral-soft text-[10px] font-black text-codiq-text-secondary">
                  {number.format(index + 1)}
                </span>
                <span className="font-semibold text-codiq-text">{row.name}</span>
              </span>
              <span className="tabular-nums text-codiq-text-muted">
                {number.format(row.units)} قطعة · {iqd(row.revenueIqd)}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <div className="text-xs text-codiq-text-muted">
          لا مبيعات في هذه الفترة.{" "}
          <Button variant="text" type="button" onClick={() => navigate(dashboard("/products/add"))}>
            أضف منتجك الأول
          </Button>
        </div>
      )}
    </Panel>
  );
}

export function MostViewed({ view: { home } }: { view: HomeView }) {
  return (
    <Panel
      title="الأكثر زيارة"
      hint="صفحات المنتجات الأكثر فتحاً في هذه الفترة."
      testId="home-most-viewed"
    >
      {home.mostViewed.length ? (
        <ol className="space-y-2 text-xs">
          {home.mostViewed.map((row) => (
            <li key={row.productId} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Eye className="h-3.5 w-3.5 text-codiq-text-muted" />
                <span className="font-semibold text-codiq-text">{row.name}</span>
              </span>
              <span className="tabular-nums text-codiq-text-muted">
                {number.format(row.views)} زيارة
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-xs text-codiq-text-muted">لا زيارات مسجّلة بعد — تُعدّ منذ اليوم.</p>
      )}
    </Panel>
  );
}

export function LowStock({ view: { home, navigate, dashboard } }: { view: HomeView }) {
  return (
    <Panel
      title="مخزون منخفض"
      hint="منتجات بلغت حد التنبيه الذي حددته — عدّ دقيق."
      testId="home-low-stock"
    >
      {home.lowStock.count ? (
        <ul className="space-y-2 text-xs">
          {home.lowStock.products.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 text-codiq-danger" />
                <span className="font-semibold text-codiq-text">{row.name}</span>
              </span>
              <span className="tabular-nums text-codiq-text-muted">
                {number.format(row.stockQuantity)} / حد {number.format(row.lowStockThreshold)}
              </span>
            </li>
          ))}
          {home.lowStock.count > home.lowStock.products.length ? (
            <li>
              <Button
                variant="text"
                type="button"
                onClick={() => navigate(dashboard("/products/inventory"))}
              >
                و{number.format(home.lowStock.count - home.lowStock.products.length)} غيرها — افتح
                المخزون
              </Button>
            </li>
          ) : null}
        </ul>
      ) : (
        <p className="text-xs text-codiq-text-muted">لا منتج تحت حدّه.</p>
      )}
    </Panel>
  );
}
