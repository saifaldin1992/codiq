/**
 * ق-537 — the numbers beside a product, read when the page is shown: the pages and lists of a
 * store are cached for a minute and more, and a count that old may be wrong.
 */
import type { Express } from "express";
import { asyncRoute, resolveStorefrontStore } from "../../http/shared.js";
import { productNumbers } from "./service.js";

export function registerProductNumberRoutes(app: Express) {
  app.get(
    "/store/:storeSlug/product-numbers",
    asyncRoute(async (request, response) => {
      const store = await resolveStorefrontStore(request.params.storeSlug);
      const products = await productNumbers(store.id, request.query.ids);
      response.setHeader("cache-control", "no-store");
      response.status(200).json({ storeSlug: store.slug, products });
    })
  );
}
