/** ق-525 — the mark of an order nobody carries: its buyer comes for it. */
import { Store } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { t } from "@/i18n";
import type { Order } from "./shared";

export function PickupBadge({ order }: { order: Order }) {
  if (order.fulfilment !== "pickup") return null;
  return (
    <Badge tone="warning" data-testid="order-pickup">
      <Store className="h-3.5 w-3.5" />
      {t("pickupOrder.badge")}
    </Badge>
  );
}
