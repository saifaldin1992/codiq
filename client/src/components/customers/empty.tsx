/**
 * ل-11: the customer directory with nothing in it. A segment, group or search that matched
 * nobody offers to show everyone again; an empty store offers «إضافة عميل» — on the merchant's
 * own screen only, since the staff shell lists customers without the add screen.
 */
import { UserPlus, UsersRound } from "lucide-react";
import { useLocation } from "wouter";
import { EmptyState } from "@/components/ui/empty-state";
import { t } from "@/i18n";

export function CustomersEmpty({ filtered, onClear }: { filtered: boolean; onClear: () => void }) {
  const [location, go] = useLocation();
  if (filtered)
    return (
      <EmptyState
        icon={UsersRound}
        title={t("empty.customers.filtered")}
        hint={t("empty.customers.filteredHint")}
        action={{ label: t("empty.customers.clear"), onClick: onClear }}
        testId="customers-empty"
      />
    );
  const canAdd = /^\/merchant\/.*dashboard\/customers$/.test(location);
  return (
    <EmptyState
      icon={UserPlus}
      title={t("empty.customers.title")}
      hint={t("empty.customers.hint")}
      action={
        canAdd ? { label: t("empty.customers.action"), onClick: () => go(`${location}/add`) } : null
      }
      testId="customers-empty"
    />
  );
}
