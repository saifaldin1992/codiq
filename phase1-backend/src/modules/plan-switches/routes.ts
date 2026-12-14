/**
 * Ideas study ل-13 — what the store's plan opens, for the screens that grey out what it does not.
 *
 *   GET /merchant/stores/:storeSlug/plan-switches     any member of the store
 *
 * The writes themselves are refused where they happen (assertPlanSwitch): bundles, custom roles
 * and integrations.
 */
import type { Express } from "express";
import { requireStoreMember } from "../../auth/staff-permissions.js";
import { asyncRoute } from "../../http/shared.js";
import { planSwitchesView } from "../../services/entitlement/switches.js";

export function registerPlanSwitchRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/plan-switches",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreMember(request);
      response
        .status(200)
        .json({ storeSlug: store.slug, ...(await planSwitchesView(store.merchantId)) });
    })
  );
}
