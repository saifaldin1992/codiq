/** Ideas study ج-7 — «يصلك خلال ١–٣ أيّام» under the fee; nothing when no window is set. */
import { Clock } from "lucide-react";
import type { DeliveryDays } from "@shared/storefront/delivery-days";
import { deliveryWindowText } from "@/lib/delivery-days";

export function DeliveryWindow({ days }: { days?: DeliveryDays | null }) {
  const text = deliveryWindowText(days);
  if (!text) return null;
  return (
    <p
      data-testid="delivery-window"
      className="flex items-center gap-1.5 text-xs font-bold opacity-80"
    >
      <Clock className="h-3.5 w-3.5" aria-hidden />
      {text}
    </p>
  );
}
