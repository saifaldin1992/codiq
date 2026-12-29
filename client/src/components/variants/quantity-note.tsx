/**
 * Ideas study ع-9 — a variant's quantity note («5×5 مل»): the small line the product pages
 * print beside a variant's name. The merchant writes it in `variant-boxes.tsx`.
 */

/** The note beside the variant's name; nothing when the variant has none. */
export function QuantityNote({ note }: { note?: string | null }) {
  if (!note) return null;
  return (
    <span data-testid="variant-quantity-note" className="mr-1.5 text-[11px] font-medium opacity-80">
      {note}
    </span>
  );
}
