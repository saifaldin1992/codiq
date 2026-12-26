/**
 * ق-524, ق-526 — what a market cart's store takes off for its bundles, and what is left to its
 * free delivery and to its least order. The store's checkout counts them, so the cart and the
 * summary say them first.
 */
import { leftToFree } from "../../../../../shared/storefront/free-delivery.js";
import { leftToMinimum } from "../../../../../shared/storefront/minimum-order.js";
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

type Amounts = { freeDeliveryFromIqd: number | null; minOrderIqd: number | null };

/** Each store of the cart, with what is left to its two amounts: null when it owes no free one. */
export function withAmountsLeft<G extends Group>(
  shopperId: string,
  groups: Map<string, G>,
  amountsOf: Map<string, Amounts>
) {
  return Promise.all(
    Array.from(groups, async ([storeId, group]) => {
      const { freeDeliveryFromIqd: from, minOrderIqd } = amountsOf.get(storeId)!;
      const quoted = Boolean(from) && !group.shipsFree && !group.digitalOnly;
      const saved = quoted || minOrderIqd ? await bundleSaving(shopperId, storeId) : 0;
      const goods = group.subtotalIqd - saved;
      return {
        ...group,
        leftToFreeIqd: quoted ? leftToFree(goods, from) : null,
        minOrderIqd,
        leftToMinimumIqd: leftToMinimum(goods, minOrderIqd),
      };
    })
  );
}
