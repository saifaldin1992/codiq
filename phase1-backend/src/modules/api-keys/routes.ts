/**
 * ق-323 (ت-9) — «مفاتيح الربط» for the store's owner, signed in himself.
 *
 *   merchant  GET|POST /merchant/stores/:storeSlug/api-keys · DELETE …/api-keys/:keyId
 *
 * Not staff, not a key: a key that could make keys would outlive its own revocation.
 */
import type { Express } from "express";
import { asyncRoute, requireMerchantStore, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { assertPlanSwitch } from "../../services/entitlement/switches.js";
import { createKeySchema, keyParamsSchema } from "./schema.js";
import { createKey, listKeys, revokeKey } from "./service.js";

export function registerApiKeyRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/api-keys",
    asyncRoute(async (request, response) => {
      const store = await requireMerchantStore(request);
      response.status(200).json({ ...(await listKeys(store.id)), storeSlug: store.slug });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/api-keys",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await requireMerchantStore(request);
      // ق-342: making a key needs a plan that opens it; listing and revoking never do.
      await assertPlanSwitch(store.merchantId, "api_keys");
      const { name } = parseOrThrow(createKeySchema, request.body ?? {});
      response.status(201).json(await createKey(store.id, store.merchantId, name));
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/api-keys/:keyId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await requireMerchantStore(request);
      const { keyId } = parseOrThrow(keyParamsSchema, request.params);
      response.status(200).json(await revokeKey(store.id, keyId));
    })
  );
}
