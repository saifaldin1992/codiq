/**
 * ق-569 — «ملف المنتجات للإعلانات».
 *
 *   merchant  GET|POST /merchant/stores/:storeSlug/marketing/ads-catalog
 *   the link  GET      /store/:storeSlug/ads-catalog/:key/products.csv
 *
 * The link opens for whoever holds it: Meta and TikTok sign in to nothing. It answers with what is
 * on sale at that moment and nothing keeps a copy, so a new price is in their next reading. It is
 * closed to every store until the platform's owner opens «marketing.ads_catalog», for one or all.
 */
import type { Express, Request } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import {
  asyncRoute,
  requireTrustedWriteOrigin,
  resolveStorefrontStore,
} from "../../http/shared.js";
import { publicUrl } from "../../notifications/messaging-compliance.service.js";
import { assertCapabilityAvailable } from "../../services/availability.service.js";
import { assertPlanSwitch } from "../../services/entitlement/switches.js";
import { adsCatalogView, makeAdsCatalogLink, readAdsCatalog } from "./service.js";

const originFor = (request: Request) =>
  new URL(publicUrl("/") ?? `${request.protocol}://${request.get("host")}`).origin;

export function registerAdsCatalogRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/marketing/ads-catalog",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "settings.manage");
      await assertCapabilityAvailable("marketing.ads_catalog", store);
      response.status(200).json(await adsCatalogView(store, originFor(request)));
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/marketing/ads-catalog",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      await assertCapabilityAvailable("marketing.ads_catalog", store);
      await assertPlanSwitch(store.merchantId, "social_pixels");
      await makeAdsCatalogLink(store.id);
      response.status(200).json(await adsCatalogView(store, originFor(request)));
    })
  );
  app.get(
    "/store/:storeSlug/ads-catalog/:key/products.csv",
    asyncRoute(async (request, response) => {
      const { storeSlug, key } = request.params;
      const store = await resolveStorefrontStore(storeSlug, { allowMaintenance: true });
      const file = await readAdsCatalog(store, key, originFor(request));
      response.setHeader("cache-control", "no-store");
      response.type("text/csv").send(file);
    })
  );
}
