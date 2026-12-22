/** ق-386 — what «reorder» could not bring back, on the list of orders and on one order. */
export function ReorderNotice({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <p
      role="status"
      aria-live="polite"
      data-testid="reorder-notice"
      className="rounded-[24px] border border-codiq-warning-border bg-codiq-warning-soft px-5 py-4 text-sm leading-6 text-codiq-warning"
    >
      {children}
    </p>
  );
}
