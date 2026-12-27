/**
 * ق-543 — the lines an order is made of. A store's own cart holds one line per option; the
 * market's may hold an option twice, with different paid add-ons, and hands its lines to the
 * checkout with the cart it wrote. Both lines take from one stock, and hold it as one.
 */
import { refusedLine } from "./refused-line.js";

export interface OrderedLine {
  id: string;
  productId: string;
  variantId: string;
  quantity: number;
  priceSnapshotIqd: number;
  addonIds: string[];
  addonsSnapshotIqd: number;
}

interface ShelfVariant {
  productName: string;
  name: string;
  isDefault: boolean;
  isPreorder: boolean;
  stockQuantity: number;
}

/** One row per option, as a store's cart and a reservation keep them. */
export function perOption<Line extends { variantId: string; quantity: number }>(
  lines: Line[]
): Line[] {
  const rows = new Map<string, Line>();
  for (const line of lines) {
    const row = rows.get(line.variantId);
    const quantity = (row?.quantity ?? 0) + line.quantity;
    rows.set(line.variantId, { ...(row ?? line), quantity });
  }
  return Array.from(rows.values());
}

/**
 * The lines the stock does not cover, an option's first line served before its next.
 * Marketplace M5: a pre-order is ordered BEFORE the stock arrives — that is what it is. Its
 * units are still reserved; it completes once the stock is there.
 */
export function shortLines<Line extends { id: string; variantId: string; quantity: number }>(
  lines: Line[],
  variantById: Map<string, ShelfVariant>,
  reservedByVariant: Map<string, number>
) {
  const taken = new Map(reservedByVariant);
  return lines.flatMap((line) => {
    const variant = variantById.get(line.variantId)!;
    if (variant.isPreorder) return [];
    const held = taken.get(line.variantId) ?? 0;
    taken.set(line.variantId, held + line.quantity);
    const available = Math.max(0, variant.stockQuantity - held);
    return available < line.quantity
      ? [refusedLine(line, variant, "insufficient_stock", available)]
      : [];
  });
}
