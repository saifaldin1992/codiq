/**
 * ق-524 — what a market cart's store takes off for its bundles, and what is left to its free
 * delivery. The store's checkout counts both, so the cart and the summary say them first.
 */
import { leftToFree } from "../../../../../shared/storefront/free-delivery.js";
import { dbForStore } from "../../../db/tenant-router.js";
import { cartBundleDiscounts } from "../../../services/bundles/cart-discounts.js";
import { MAX_LINES } from "./rules.js";

export async function bundleSaving(shopperId: string, storeId: string) {
  const db = await dbForStore(storeId);
  const lines = await db.marketCartItem.findMany({
    where: { storeId, cart: { shopperId } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: MAX_LINES,
    select: { id: true, variantId: true, quantity: true, priceSnapshotIqd: true },
  });
  return (await cartBundleDiscounts(db, storeId, lines)).totalIqd;
}

type Group = { subtotalIqd: number; shipsFree: boolean; digitalOnly: boolean };

/** Each store of the cart, with what is left to its free delivery: null when none is owed. */
export function withLeftToFree<G extends Group>(
  shopperId: string,
  groups: Map<string, G>,
  fromOf: Map<string, number | null>
) {
  return Promise.all(
    Array.from(groups, async ([storeId, group]) => {
      const from = fromOf.get(storeId);
      const quoted = Boolean(from) && !group.shipsFree && !group.digitalOnly;
      const goods = quoted ? group.subtotalIqd - (await bundleSaving(shopperId, storeId)) : 0;
      return { ...group, leftToFreeIqd: quoted ? leftToFree(goods, from) : null };
    })
  );
}
