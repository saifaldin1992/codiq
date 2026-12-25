/**
 * Ideas study م-4 — the bundles a cart holds whole, priced. The checkout calls this inside its
 * transaction with the lines it has just held to the live price; the cart's preview calls it
 * with the same lines, so the shopper sees the number he will pay.
 */
import type { DbClient } from "../entitlement/plans.js";
import { storeFeatureStopped } from "../entitlement/switches.js";
import { applyBundles } from "./allocation.js";

type CartLine = { id: string; variantId: string; quantity: number; priceSnapshotIqd: number };

/** A store keeps a short list; a cart reaches only the bundles one of its products is in. */
const BUNDLES_PER_CART = 50;

export async function cartBundleDiscounts(db: DbClient, storeId: string, lines: CartLine[]) {
  const bundles = lines.length
    ? await db.productBundle.findMany({
        where: {
          storeId,
          isActive: true,
          items: { some: { variantId: { in: lines.map((line) => line.variantId) } } },
        },
        select: {
          id: true,
          name: true,
          priceIqd: true,
          items: { select: { variantId: true, quantity: true }, orderBy: { position: "asc" } },
        },
        orderBy: { id: "asc" },
        take: BUNDLES_PER_CART,
      })
    : [];
  // ق-511: a plan that no longer opens bundles sells the same products at their own prices.
  const stopped = bundles.length > 0 && (await storeFeatureStopped(storeId, "bundles", db));
  return applyBundles(
    stopped ? [] : bundles,
    lines.map((line) => ({ ...line, unitPriceIqd: line.priceSnapshotIqd }))
  );
}
