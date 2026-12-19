/**
 * ق-315 — the store's return window. Read with `orders.view` (whoever answers returns needs to
 * know it), changed as a store setting (`settings.manage`); both behind `cx.returns`.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { assertCapabilityAvailable } from "../../services/availability.service.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { returnWindowSchema } from "./schema.js";
import { returnPolicy, setReturnPolicy } from "./service.js";

export function registerReturnPolicyRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/settings/returns",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "orders.view");
      await assertCapabilityAvailable("cx.returns", store);
      response.status(200).json({ storeSlug: store.slug, returns: await returnPolicy(store.id) });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/settings/returns",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      await assertCapabilityAvailable("cx.returns", store);
      const input = parseOrThrow(returnWindowSchema, request.body ?? {});
      const returns = await setReturnPolicy(store.id, input);
      response.status(200).json({ storeSlug: store.slug, returns });
    })
  );
}
