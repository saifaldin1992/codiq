/** A ticket page carries its newest two hundred messages; this says older ones exist. */
export function TicketEarlierNote({ shown }: { shown?: boolean }) {
  if (!shown) return null;
  return (
    <p
      className="text-center text-[11px] text-[var(--codiq-text-muted)]"
      data-testid="ticket-earlier-comments"
    >
      تظهر آخر ٢٠٠ رسالة فقط.
    </p>
  );
}
