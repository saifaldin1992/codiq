/**
 * ل-11: the product list with nothing in it. A search that matched nothing offers to clear it;
 * an empty store offers «إضافة منتج» — on the merchant's own screen only, since the staff shell
 * lists products without the add screen.
 */
import { PackagePlus, SearchX } from "lucide-react";
import { useLocation } from "wouter";
import { EmptyState } from "@/components/ui/empty-state";
import { t } from "@/i18n";

export function ProductsEmpty({ filtered, onClear }: { filtered: boolean; onClear: () => void }) {
  const [location, go] = useLocation();
  if (filtered)
    return (
      <EmptyState
        icon={SearchX}
        title={t("empty.products.filtered")}
        hint={t("empty.products.filteredHint")}
        action={{ label: t("empty.products.clear"), onClick: onClear }}
        testId="products-empty"
      />
    );
  const canAdd = /^\/merchant\/.*dashboard\/products$/.test(location);
  return (
    <EmptyState
      icon={PackagePlus}
      title={t("empty.products.title")}
      hint={t("empty.products.hint")}
      action={
        canAdd ? { label: t("empty.products.action"), onClick: () => go(`${location}/add`) } : null
      }
      testId="products-empty"
    />
  );
}
