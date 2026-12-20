/**
 * ق-246 — the handover facts typed beside «قيد التوصيل»: the courier and the waybill, and once
 * handed over, when (and when its cash came back). Split from detail.tsx (ق-365) so the order
 * screen could take the return reason without growing.
 */
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { arOrderReturns as words } from "@/i18n/ar-order-returns";
import { LOCALE } from "@/lib/locale";
import type { Order } from "./shared";

const at = (iso: string) => new Date(iso).toLocaleString(LOCALE);

export function DeliveryFields({
  courierName,
  setCourierName,
  trackingNumber,
  setTrackingNumber,
  courierSuggestions,
  order,
  pendingDelivery,
  onSave,
}: {
  courierName: string;
  setCourierName: (value: string) => void;
  trackingNumber: string;
  setTrackingNumber: (value: string) => void;
  courierSuggestions: string[];
  order: Order;
  pendingDelivery: boolean;
  onSave: () => void;
}) {
  return (
    <div data-testid="delivery-fields" className="mt-4 grid gap-3 sm:grid-cols-2">
      <label className="block">
        <span className="mb-1.5 block text-xs font-bold text-codiq-text-muted">
          {words.courier}
        </span>
        <input
          list="courier-suggestions"
          value={courierName}
          onChange={(event) => setCourierName(event.target.value)}
          maxLength={120}
          className="w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2.5 text-sm text-codiq-text outline-none focus:border-codiq-accent focus:ring-4 focus:ring-codiq-accent/10"
          placeholder={words.courierPlaceholder}
        />
        <datalist id="courier-suggestions">
          {courierSuggestions.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </label>
      <label className="block">
        <span className="mb-1.5 block text-xs font-bold text-codiq-text-muted">
          {words.tracking}
        </span>
        <input
          value={trackingNumber}
          onChange={(event) => setTrackingNumber(event.target.value)}
          maxLength={120}
          className="w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2.5 text-sm text-codiq-text outline-none focus:border-codiq-accent focus:ring-4 focus:ring-codiq-accent/10"
          placeholder={words.trackingPlaceholder}
        />
      </label>
      {order.handedOverAt ? (
        <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 text-xs text-codiq-text-muted">
          <span>
            {words.handedOver.replace("{at}", at(order.handedOverAt))}
            {order.codCollectedAt
              ? words.cashCollected.replace("{at}", at(order.codCollectedAt))
              : ""}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pendingDelivery}
            onClick={onSave}
            className="rounded-xl"
            data-testid="delivery-save"
          >
            {pendingDelivery ? <LoaderCircle className="ml-1 h-3.5 w-3.5 animate-spin" /> : null}
            {words.saveDelivery}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
