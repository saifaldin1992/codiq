/**
 * Messaging — every route, by who calls it (ق-262, spec §٢-١):
 *
 *   shopper     /market/messages…                      routes/market.ts
 *   customer    /store/:storeSlug/account/messages…    routes/storefront.ts
 *   store       /merchant/stores/:storeSlug/messages…  routes/store.ts   (messages.reply)
 *   merchant    /merchant/stores/:storeSlug/platform-thread  routes/merchant.ts
 *               /merchant/broadcasts…
 *   platform    /platform/messages/…                   routes/platform.ts (ر-ب)
 *   teams       …/team-messages (store and platform)   routes/team.ts (ر-ج)
 *
 * The store side always goes through `requireStoreActor`, the customer side through
 * `requireStorefrontCustomer`: each takes the store from the path AND the session, so each store's
 * messages are its own.
 */
import type { Express } from "express";
import { registerMarketMessageRoutes } from "./routes/market.js";
import { registerMerchantMessageRoutes } from "./routes/merchant.js";
import { registerPlatformMessageRoutes } from "./routes/platform.js";
import { registerStorefrontMessageRoutes } from "./routes/storefront.js";
import { registerStoreMessageRoutes } from "./routes/store.js";
import { registerTeamMessageRoutes } from "./routes/team.js";

export function registerMessagingRoutes(app: Express) {
  registerMarketMessageRoutes(app);
  registerStorefrontMessageRoutes(app);
  registerStoreMessageRoutes(app);
  registerMerchantMessageRoutes(app);
  registerPlatformMessageRoutes(app);
  registerTeamMessageRoutes(app);
}
