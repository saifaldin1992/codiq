/** ق-472 — «وصل طلب جديد»: said once above the list, and said aloud to a screen reader. */
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { numberFormat } from "@/lib/locale";

/** Arabic counts change the noun: one, two, 3–10, then the singular again. */
function words(count: number) {
  if (count === 1) return t("orders.list.arrived.one");
  if (count === 2) return t("orders.list.arrived.two");
  const said = { count: numberFormat.format(count) };
  return count <= 10 ? t("orders.list.arrived.few", said) : t("orders.list.arrived.many", said);
}

export function ArrivedNotice({ count, onSee }: { count: number; onSee: () => void }) {
  return (
    <div role="status" className={count ? "sticky top-2 z-30" : undefined}>
      {count ? (
        <div
          data-testid="orders-arrived"
          className="flex items-center justify-between gap-3 rounded-2xl bg-codiq-accent px-4 py-2 text-sm font-bold text-codiq-on-fill shadow-lg"
        >
          <span className="flex items-center gap-2">
            <BellRing className="h-4 w-4 shrink-0" />
            {words(count)}
          </span>
          <Button type="button" size="sm" variant="secondary" onClick={onSee}>
            {t(count === 1 ? "orders.list.arrived.see" : "orders.list.arrived.seeAll")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
