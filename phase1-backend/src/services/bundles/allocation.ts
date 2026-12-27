/**
 * Ideas study م-4 — which bundles a set of lines completes, and how each bundle's saving is
 * spread over its lines. Pure: the checkout calls it under its lock with the locked prices, the
 * cart calls it to show the shopper the same number before he pays.
 *
 * THE OWNER'S RULE (2026-12-14). A bundle's saving is its products' price minus the bundle's
 * price, spread over the bundle's lines IN PROPORTION TO EACH LINE'S PRICE, each share rounded
 * down, the remainder on the LAST line. The share is stored on the order line
 * (`order_items.discount_iqd`), so a partial return refunds the line's price after its share.
 *
 *  · A bundle applies as many times as the lines hold it whole; a unit beyond that is full price.
 *  · Bundles that share a product: the bigger saving takes the units first.
 *  · A bundle that saves nothing at today's prices (a deal lowered one of them) applies nowhere.
 *  · No share exceeds its line's price. The remainder could, in a bundle priced near zero with
 *    one cheap line last; the excess then moves to the earlier lines, which have room.
 */
interface BundleDefinition {
  id: string;
  name: string;
  priceIqd: number;
  items: Array<{ variantId: string; quantity: number }>;
}

interface PricedLine {
  id: string;
  variantId: string;
  quantity: number;
  unitPriceIqd: number;
}

interface AppliedBundle {
  bundleId: string;
  name: string;
  count: number;
  discountIqd: number;
}

/** One bundle's saving over its items, in proportion, the remainder last, none past its price. */
function shares(saving: number, weights: number[]): number[] {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const out = weights.map((weight) => Math.floor((saving * weight) / total));
  const last = out.length - 1;
  out[last] = saving - out.slice(0, last).reduce((sum, share) => sum + share, 0);
  for (let index = 0; out[last] > weights[last] && index < last; index += 1) {
    const moved = Math.min(out[last] - weights[last], weights[index] - out[index]);
    out[index] += moved;
    out[last] -= moved;
  }
  return out;
}

/** ق-543: an option in two lines of the cart — its discount over both, by what each costs. */
function overLines(lines: PricedLine[], discounts: Map<string, number>) {
  return new Map(
    Array.from(discounts).flatMap(([variantId, discount]) => {
      if (!discount) return [];
      const own = lines.filter((line) => line.variantId === variantId);
      const each = shares(
        discount,
        own.map((line) => line.unitPriceIqd * line.quantity)
      );
      return own.map((line, index) => [line.id, each[index]] as const);
    })
  );
}

export function applyBundles(bundles: BundleDefinition[], lines: PricedLine[]) {
  const lineOf = new Map(lines.map((line) => [line.variantId, line]));
  const left = new Map<string, number>();
  for (const line of lines)
    left.set(line.variantId, (left.get(line.variantId) ?? 0) + line.quantity);
  const priced = bundles.flatMap((bundle) => {
    const weights = bundle.items.map((item) =>
      lineOf.has(item.variantId) ? lineOf.get(item.variantId)!.unitPriceIqd * item.quantity : -1
    );
    if (!bundle.items.length || weights.some((weight) => weight < 0)) return [];
    const saving = weights.reduce((sum, weight) => sum + weight, 0) - bundle.priceIqd;
    return saving > 0 ? [{ bundle, weights, saving }] : [];
  });
  priced.sort((a, b) => b.saving - a.saving || a.bundle.id.localeCompare(b.bundle.id));
  const applied: AppliedBundle[] = [];
  const discounts = new Map<string, number>();
  for (const { bundle, weights, saving } of priced) {
    const count = Math.min(
      ...bundle.items.map((item) => Math.floor((left.get(item.variantId) ?? 0) / item.quantity))
    );
    if (count < 1) continue;
    const each = shares(saving, weights);
    bundle.items.forEach((item, index) => {
      left.set(item.variantId, left.get(item.variantId)! - count * item.quantity);
      const before = discounts.get(item.variantId) ?? 0;
      discounts.set(item.variantId, before + count * each[index]);
    });
    applied.push({ bundleId: bundle.id, name: bundle.name, count, discountIqd: count * saving });
  }
  const totalIqd = applied.reduce((sum, entry) => sum + entry.discountIqd, 0);
  return { applied, lineDiscounts: overLines(lines, discounts), totalIqd };
}
