import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import type { DeliveryAreas } from "./use-delivery-areas";

/** Under the governorate field: the list did not arrive (and another try), or it is empty. */
export function AreasProblem({ where }: { where: DeliveryAreas }) {
  if (where.areasFailed)
    return (
      <div role="alert" data-testid="areas-failed" className="mt-2 flex items-center gap-3 text-xs">
        <span className="leading-5 text-codiq-danger">{t("areas.failed")}</span>
        <Button type="button" variant="outline" size="sm" onClick={where.loadAreas}>
          {t("net.retry")}
        </Button>
      </div>
    );
  if (where.loadingAreas || where.areas.length) return null;
  return (
    <p role="alert" data-testid="areas-none" className="mt-2 text-xs leading-5 text-codiq-danger">
      {t("areas.none")}
    </p>
  );
}
