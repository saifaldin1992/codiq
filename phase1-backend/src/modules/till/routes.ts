/** ق-520 — the till's screen, beside the sale: the product of a scanned code. */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { assertCapabilityAvailable } from "../../services/availability.service.js";
import { productsOfCode } from "./code.js";
import { tillCodeQuerySchema } from "./schema.js";

export function registerTillRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/pos/scan",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "pos.sell");
      await assertCapabilityAvailable("pos.sell", store);
      const { code } = parseOrThrow(tillCodeQuerySchema, { code: request.query.code });
      const products = await productsOfCode(store.id, code);
      response.status(200).json({ storeSlug: store.slug, products });
    })
  );
}
