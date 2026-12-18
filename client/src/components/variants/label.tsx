/**
 * A variant's label on a picker button: its colour swatch (ك-2), its name, and its quantity
 * note («5×5 مل», ع-9) — the same on the store and the market product pages.
 */
import { QuantityNote } from "./quantity-note";
import { SwatchDot } from "./swatch";

export function VariantLabel({
  variant,
}: {
  variant: { name: string; swatch?: string | null; quantityNote?: string | null };
}) {
  return (
    <>
      <SwatchDot color={variant.swatch} />
      <span>{variant.name}</span>
      <QuantityNote note={variant.quantityNote} />
    </>
  );
}
