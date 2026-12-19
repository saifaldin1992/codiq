/** One label-and-amount line of the checkout summary. */
export function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-codiq-text-secondary">
      <span>{label}</span>
      <span className="font-bold text-codiq-text">{value}</span>
    </div>
  );
}
