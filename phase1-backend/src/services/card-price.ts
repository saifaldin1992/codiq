/**
 * ق-483 — what a product's card says it costs, wherever a shopper meets it: the catalog, «عناصر قد
 * تعجبك», «يُشترى معه عادة», a search engine's result. The price is what its options sell at now,
 * so a running sale or deal is in it, with the list price beside it while one lowers it.
 */
import type { Prisma } from "@prisma/client";
import { dbForStore } from "../db/tenant-router.js";
import { livePrices } from "./live-price.js";

export const CARD_PRICE_COLUMNS = {
  priceIqd: true,
  compareAtPriceIqd: true,
  variants: { where: { isActive: true, deletedAt: null }, select: { id: true, priceIqd: true } },
} satisfies Prisma.ProductSelect;

type Priced = {
  priceIqd: number;
  compareAtPriceIqd: number | null;
  variants: readonly { id: string; priceIqd: number }[];
};

/** `live`: what each option sells at now (`livePrices`). */
export function cardPrice(product: Priced, live: Map<string, number>) {
  const now = product.variants.map((variant) => live.get(variant.id) ?? variant.priceIqd);
  const listMin = Math.min(...product.variants.map((variant) => variant.priceIqd));
  const minPriceIqd = now.length ? Math.min(...now) : product.priceIqd;
  return {
    priceIqd: product.priceIqd,
    compareAtPriceIqd: product.compareAtPriceIqd, // ك-1: the card's crossed «قبل» price
    minPriceIqd,
    maxPriceIqd: now.length ? Math.max(...now) : product.priceIqd,
    // ك-4: while a sale or a deal lowers it, the price it comes back to.
    listPriceIqd: now.length && minPriceIqd < listMin ? listMin : null,
  };
}

export type CardPrice = ReturnType<typeof cardPrice>;

/** productId → its card's price, for lists that hold no more than the ids. */
export async function cardPrices(
  storeId: string,
  productIds: readonly string[]
): Promise<Map<string, CardPrice>> {
  if (!productIds.length) return new Map();
  const db = await dbForStore(storeId);
  const products = await db.product.findMany({
    where: { storeId, id: { in: [...productIds] }, deletedAt: null },
    select: { id: true, ...CARD_PRICE_COLUMNS },
  });
  const live = await livePrices(
    db,
    products.flatMap((product) => product.variants.map((variant) => variant.id))
  );
  return new Map(
    products.map((product) => {
      const price = cardPrice(product, live);
      return [product.id, { ...price, priceIqd: price.minPriceIqd }];
    })
  );
}
