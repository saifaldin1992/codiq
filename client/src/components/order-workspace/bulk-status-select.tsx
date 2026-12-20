/**
 * The bulk action's target status. ق-365: «مُرجَع» is not offered — a return is chosen per
 * order, with a reason for the stage that order is at; one reason for a mixed batch would be
 * wrong for some of it. (The server still takes a batch return that names its reason.)
 */
import { arOrderReturns as words } from "@/i18n/ar-order-returns";
import { statuses, type OrderStatus } from "./shared";

export function BulkStatusSelect({
  value,
  onChange,
}: {
  value: OrderStatus | "";
  onChange: (value: OrderStatus | "") => void;
}) {
  return (
    <select
      aria-label={words.bulkTarget}
      data-testid="orders-bulk-status"
      value={value}
      onChange={(event) => onChange(event.target.value as OrderStatus | "")}
      className="rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-xs text-codiq-text outline-none focus:border-codiq-accent"
    >
      <option value="">{words.bulkPick}</option>
      {Object.entries(statuses)
        .filter(([status]) => status !== "returned")
        .map(([status, { label }]) => (
          <option key={status} value={status}>
            {label}
          </option>
        ))}
    </select>
  );
}
