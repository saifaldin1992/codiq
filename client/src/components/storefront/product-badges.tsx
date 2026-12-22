/**
 * The product page's badges above the price: «يتطلب وصفة طبية» (phase 20B-1) and, for ideas study
 * ك-5, «توصيل مجاني» with its rule in one short line — the fee falls when the order holds only
 * products like this one (ق-298), which is what the checkout charges.
 */
import { Truck } from "lucide-react";
import { t } from "@/i18n";
import { Badge } from "@/components/ui/badge";

const PILL = "mt-3 inline-flex w-fit items-center rounded-full px-3 py-1.5 text-xs font-bold";

export function ProductBadges(props: { requiresPrescription?: boolean; freeDelivery?: boolean }) {
  return (
    <>
      {props.requiresPrescription ? (
        <span
          data-testid="prescription-badge"
          className={`${PILL} bg-codiq-highlight-soft text-codiq-highlight-strong`}
        >
          {t("storefront.prescription")}
        </span>
      ) : null}
      {props.freeDelivery ? (
        <Badge data-testid="free-delivery-badge" tone="success" size="lg" className="mt-3">
          <Truck className="h-3.5 w-3.5" aria-hidden />
          {t("storefront.freeDelivery")}
          <span className="font-medium opacity-80">· {t("storefront.freeDelivery.hint")}</span>
        </Badge>
      ) : null}
    </>
  );
}
