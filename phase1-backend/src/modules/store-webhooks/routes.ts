/**
 * ق-331 (24-د) — «Webhooks» for the store's owner, signed in himself (as for API keys: an
 * address that receives his orders is his to set, not staff's, and never a key's).
 *
 *   merchant  GET|POST /merchant/stores/:storeSlug/webhooks
 *             DELETE   /merchant/stores/:storeSlug/webhooks/:webhookId
 *             POST     /merchant/stores/:storeSlug/webhooks/:webhookId/enable | /ping
 */
import type { Express } from "express";
import { asyncRoute, requireMerchantStore, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { assertPlanSwitch } from "../../services/entitlement/switches.js";
import { createWebhookSchema, webhookParamsSchema } from "./schema.js";
import {
  createWebhook,
  deleteWebhook,
  enableWebhook,
  pingWebhook,
  webhooksOverview,
} from "./service.js";

export function registerWebhookRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/webhooks",
    asyncRoute(async (request, response) => {
      const store = await requireMerchantStore(request);
      response.status(200).json(await webhooksOverview(store));
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/webhooks",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await requireMerchantStore(request);
      // ق-342: adding or re-enabling an address needs a plan that opens webhooks; reading,
      // deleting and a test ping never do.
      await assertPlanSwitch(store.merchantId, "webhooks");
      const input = parseOrThrow(createWebhookSchema, request.body ?? {});
      response.status(201).json(await createWebhook(store.id, store.merchantId, input));
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/webhooks/:webhookId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await requireMerchantStore(request);
      const { webhookId } = parseOrThrow(webhookParamsSchema, request.params);
      response.status(200).json(await deleteWebhook(store.id, webhookId));
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/webhooks/:webhookId/enable",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await requireMerchantStore(request);
      const { webhookId } = parseOrThrow(webhookParamsSchema, request.params);
      await assertPlanSwitch(store.merchantId, "webhooks");
      response.status(200).json(await enableWebhook(store.id, webhookId));
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/webhooks/:webhookId/ping",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await requireMerchantStore(request);
      const { webhookId } = parseOrThrow(webhookParamsSchema, request.params);
      response.status(200).json(await pingWebhook(store, webhookId));
    })
  );
}
