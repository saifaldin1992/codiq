/**
 * Ideas study ل-1/ل-2 — GET the store's waiting counts. Any ONE of the two codes opens it; each
 * number inside is then gated by its own (the service drops what the viewer may not open).
 */
import type { Express } from "express";
import { requireStoreActorAny } from "../../auth/staff-permissions.js";
import { asyncRoute } from "../../http/shared.js";
import { storeAttention } from "./service.js";

export function registerMerchantAttentionRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/attention",
    asyncRoute(async (request, response) => {
      const { store, actor, permissions } = await requireStoreActorAny(request, [
        "orders.view",
        "messages.reply",
      ]);
      response.setHeader("cache-control", "no-store");
      const counts = await storeAttention(store.id, permissions, actor.kind === "merchant");
      response.status(200).json({ storeSlug: store.slug, counts });
    })
  );
}
