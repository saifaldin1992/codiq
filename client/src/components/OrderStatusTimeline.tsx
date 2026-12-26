import { orderDateTime, orderStatusLabel } from "@/lib/customer-order-status";

/**
 * The order's path as the shopper sees it — status and time, nothing internal.
 * Drawn the same on the account's order page and on the public tracking page.
 */
export function OrderStatusTimeline({
  events,
  pickup,
}: {
  pickup?: boolean;
  events: ReadonlyArray<{ toStatus: string; createdAt: string }>;
}) {
  return (
    <ol className="mt-5 space-y-5 border-r-2 border-codiq-border-strong pr-4">
      {events.map((event, index) => (
        <li key={`${event.toStatus}-${event.createdAt}-${index}`} className="relative">
          <span className="absolute -right-[22px] top-1 h-3 w-3 rounded-full border-2 border-codiq-surface bg-codiq-accent" />
          <p className="text-sm font-black text-codiq-text-secondary">
            {orderStatusLabel(event.toStatus, pickup)}
          </p>
          <p className="mt-1 text-xs text-codiq-text-muted">{orderDateTime(event.createdAt)}</p>
        </li>
      ))}
    </ol>
  );
}
