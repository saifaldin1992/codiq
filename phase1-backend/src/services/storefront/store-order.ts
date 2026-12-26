/**
 * ق-536 — the store's list as its merchant arranged it: what he pinned, then the newest. A list
 * that asks for an order of its own (a search, a sort, a collection) is answered as it asks.
 */
import { parseListLimit } from "../list-page.js";
import { MAX_PINNED, pinnedIds } from "../pinned-products.js";
import { publicProducts } from "./catalog.js";

type Asked = Record<
  "limit" | "cursor" | "categoryId" | "q" | "sort" | "collectionId" | "brandId",
  unknown
>;

export async function storeProducts(storeId: string, asked: Partial<Asked>) {
  const { limit, cursor, categoryId, q, sort, collectionId, brandId } = asked;
  const plain = !q && !sort && !collectionId;
  const pinned = plain ? await pinnedIds(storeId) : [];
  if (!pinned.length)
    return publicProducts(storeId, limit, cursor, categoryId, q, sort, collectionId, brandId);
  const list = (size: number, from: unknown, order?: string, without?: string[]) =>
    publicProducts(storeId, size, from, categoryId, "", order, "", brandId, without);
  const first = cursor ? [] : (await list(MAX_PINNED, undefined, "pinned")).products;
  // At least one of the rest, so that the page has a place to go on from.
  const left = Math.max(parseListLimit(limit, 100, 24) - first.length, 1);
  const rest = await list(left, cursor, undefined, pinned);
  return { products: [...first, ...rest.products], nextCursor: rest.nextCursor };
}
