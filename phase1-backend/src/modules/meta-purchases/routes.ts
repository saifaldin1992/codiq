/**
 * ق-570 — «المشتريات إلى Meta من كودك»: the merchant's key, and what Meta answered last.
 *
 *   GET|PUT /merchant/stores/:storeSlug/marketing/meta-purchases
 *
 * Closed to every store until the platform's owner opens «marketing.meta_purchases». The key goes
 * in and never comes out: the answer says only that there is one.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { assertCapabilityAvailable } from "../../services/availability.service.js";
import { assertPlanSwitch } from "../../services/entitlement/switches.js";
import { metaPurchasesSchema } from "./schema.js";
import { metaPurchasesView, saveMetaPurchases } from "./service.js";

export function registerMetaPurchasesRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/marketing/meta-purchases",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "settings.manage");
      await assertCapabilityAvailable("marketing.meta_purchases", store);
      response.status(200).json(await metaPurchasesView(store.id));
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/marketing/meta-purchases",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      await assertCapabilityAvailable("marketing.meta_purchases", store);
      const input = parseOrThrow(metaPurchasesSchema, request.body ?? {});
      if (input.metaKey || input.testCode)
        await assertPlanSwitch(store.merchantId, "social_pixels");
      await saveMetaPurchases(store.id, input);
      response.status(200).json(await metaPurchasesView(store.id));
    })
  );
}
