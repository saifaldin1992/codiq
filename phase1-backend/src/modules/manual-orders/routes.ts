/**
 * Ideas study ج-1 — the merchant enters an order by hand. Behind `orders.update`: whoever may
 * move the store's orders along may write one down for a customer who rang.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { manualOrderSchema } from "./schema.js";
import { createManualOrder } from "./service.js";

export function registerManualOrderRoutes(app: Express) {
  app.post(
    "/merchant/stores/:storeSlug/manual-orders",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, actor } = await requireStoreActor(request, "orders.update");
      const input = parseOrThrow(manualOrderSchema, request.body ?? {});
      const result = await createManualOrder(store, { kind: actor.kind, id: actor.id }, input);
      response
        .status(result.replayed ? 200 : 201)
        .json({ storeSlug: store.slug, replayed: result.replayed, order: result.order });
    })
  );
}
