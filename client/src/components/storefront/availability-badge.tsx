/** Whether the product can be bought now, under its price; read out when a variant changes it. */
import { CheckCircle2, PackageX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { t } from "@/i18n";

export function AvailabilityBadge({ available }: { available: boolean }) {
  const Icon = available ? CheckCircle2 : PackageX;
  return (
    <Badge
      role="status"
      data-testid="product-availability"
      tone={available ? "success" : "warning"}
      size="lg"
      className="mt-2"
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {t(available ? "storefront.available" : "storefront.soldOut")}
    </Badge>
  );
}
