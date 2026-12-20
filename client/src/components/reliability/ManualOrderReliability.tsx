/**
 * ق-365 — in the manual order form, beside the customer's phone: a check for stores whose plan
 * opens «موثوقيّة الزبون», nothing at all for the others (the menu entry says where to upgrade).
 */
import { t } from "@/i18n";
import { usePlanSwitches } from "@/lib/plan-switches";
import { ReliabilityCheck } from "./ReliabilityCheck";

export function ManualOrderReliability({ storeSlug, phone }: { storeSlug: string; phone: string }) {
  const plan = usePlanSwitches(storeSlug);
  if (!plan?.switches.customer_reliability) return null;
  return (
    <div data-testid="manual-order-reliability" className="mt-4">
      <ReliabilityCheck
        storeSlug={storeSlug}
        phone={phone}
        source="manual_order"
        label={t("reliability.checkManual")}
      />
    </div>
  );
}
