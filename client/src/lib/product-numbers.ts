/** ق-537 — the numbers of the products on the page, asked for together: one request for a list. */
import type { ProductNumbers } from "@shared/storefront/product-numbers";
import { storefrontRequest } from "./storefront-request";

const MOST = 100;
const GATHER_MS = 40;
type Waiting = Map<string, ((numbers: ProductNumbers | null) => void)[]>;
const waiting = new Map<string, Waiting>();

async function ask(slug: string, asked: Waiting) {
  const ids = Array.from(asked.keys());
  for (let from = 0; from < ids.length; from += MOST) {
    const some = ids.slice(from, from + MOST);
    // A number that did not arrive is not shown; the product is, all the same.
    const body = await storefrontRequest<{ products: ProductNumbers[] }>(
      `/api/store/${encodeURIComponent(slug)}/product-numbers?ids=${some.join(",")}`
    ).catch(() => ({ products: [] }));
    const byId = new Map(body.products.map((product) => [product.id, product]));
    for (const id of some) asked.get(id)?.forEach((tell) => tell(byId.get(id) ?? null));
  }
}

export function numbersOf(slug: string, id: string): Promise<ProductNumbers | null> {
  let asked = waiting.get(slug);
  if (!asked) {
    asked = new Map();
    waiting.set(slug, asked);
    const now = asked;
    // The lists of one page are drawn a few milliseconds apart.
    window.setTimeout(() => {
      waiting.delete(slug);
      void ask(slug, now);
    }, GATHER_MS);
  }
  const its = asked;
  return new Promise((tell) => its.set(id, [...(its.get(id) ?? []), tell]));
}
