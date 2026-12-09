import type { ReactNode } from "react";

/** The small label above a fact in the order side panel. */
export function OrderFactLabel({ children, warning }: { children: ReactNode; warning?: boolean }) {
  const tone = warning ? "text-codiq-warning" : "text-codiq-text-muted";
  return <span className={`block text-[11px] font-bold ${tone}`}>{children}</span>;
}

/** One labelled fact in the order side panel: the label, then its value. */
export function OrderFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p>
      <OrderFactLabel>{label}</OrderFactLabel>
      <span className="mt-1 block font-semibold text-codiq-text-secondary">{children}</span>
    </p>
  );
}
