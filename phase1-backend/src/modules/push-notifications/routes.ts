/**
 * ق-322 — push notifications.
 *
 *   anyone    GET /public/push/key — on or off, and the public key a browser subscribes with
 *   shopper   GET|PUT|DELETE /market/push/subscription — the market app on his phone
 *   customer  GET|PUT|DELETE /store/:storeSlug/push/subscription — one store's app
 *   store     GET|POST /merchant/stores/:storeSlug/push/broadcasts — a message to its followers
 *   merchant  GET|PUT|DELETE /merchant/push/subscription — his own phone (routes/merchant.ts)
 *
 * GET takes `?endpoint=` and answers whether that browser is subscribed, and to offers too.
 */
import type { Express } from "express";
import {
  asyncRoute,
  cachePublicStorefront,
  requireStorefrontCustomer,
  requireTrustedWriteOrigin,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { requireShopper } from "../market-account/shopper-auth.js";
import { broadcastOverview, createBroadcast } from "./broadcast.js";
import { broadcastSchema, subscribeSchema, unsubscribeSchema } from "./schema.js";
import {
  pushKey,
  pushSubscriptionState,
  removePushSubscription,
  savePushSubscription,
} from "./subscriptions.js";

function marketRoutes(app: Express) {
  app.get(
    "/market/push/subscription",
    asyncRoute(async (request, response) => {
      const { shopper } = await requireShopper(request);
      const { endpoint } = parseOrThrow(unsubscribeSchema, request.query);
      response.status(200).json(await pushSubscriptionState({ shopperId: shopper.id }, endpoint));
    })
  );
  app.put(
    "/market/push/subscription",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      const input = parseOrThrow(subscribeSchema, request.body ?? {});
      response.status(200).json(await savePushSubscription({ shopperId: shopper.id }, input));
    })
  );
  app.delete(
    "/market/push/subscription",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      const { endpoint } = parseOrThrow(unsubscribeSchema, request.body ?? {});
      response.status(200).json(await removePushSubscription({ shopperId: shopper.id }, endpoint));
    })
  );
}

function storeRoutes(app: Express) {
  app.get(
    "/store/:storeSlug/push/subscription",
    asyncRoute(async (request, response) => {
      const { store, customer } = await requireStorefrontCustomer(request);
      const { endpoint } = parseOrThrow(unsubscribeSchema, request.query);
      const owner = { storeId: store.id, customerId: customer.id };
      response.status(200).json(await pushSubscriptionState(owner, endpoint));
    })
  );
  app.put(
    "/store/:storeSlug/push/subscription",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, customer } = await requireStorefrontCustomer(request);
      const input = parseOrThrow(subscribeSchema, request.body ?? {});
      const owner = { storeId: store.id, customerId: customer.id };
      response.status(200).json(await savePushSubscription(owner, input));
    })
  );
  app.delete(
    "/store/:storeSlug/push/subscription",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, customer } = await requireStorefrontCustomer(request);
      const { endpoint } = parseOrThrow(unsubscribeSchema, request.body ?? {});
      const owner = { storeId: store.id, customerId: customer.id };
      response.status(200).json(await removePushSubscription(owner, endpoint));
    })
  );
}

/** The owner or the store's manager (settings.manage); an API key never holds it. */
function broadcastRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/push/broadcasts",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "settings.manage");
      response.status(200).json(await broadcastOverview(store));
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/push/broadcasts",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, actor } = await requireStoreActor(request, "settings.manage");
      const { body } = parseOrThrow(broadcastSchema, request.body ?? {});
      response.status(202).json({ broadcast: await createBroadcast(store.id, actor.id, body) });
    })
  );
}

export function registerPushRoutes(app: Express) {
  marketRoutes(app);
  storeRoutes(app);
  broadcastRoutes(app);
  app.get(
    "/public/push/key",
    asyncRoute(async (_request, response) => {
      cachePublicStorefront(response);
      response.status(200).json(pushKey());
    })
  );
}
