/**
 * ق-334 (24-ب) — «نطاقك الخاصّ» for the store's owner, signed in himself.
 *
 *   merchant  GET|POST|DELETE /merchant/stores/:storeSlug/domain
 *             POST            /merchant/stores/:storeSlug/domain/check
 */
import type { Express } from "express";
import { asyncRoute, requireMerchantStore, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { connectDomainSchema } from "./schema.js";
import { checkDomain, connectDomain, domainOverview, removeDomain } from "./service.js";

export function registerDomainRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/domain",
    asyncRoute(async (request, response) => {
      const store = await requireMerchantStore(request);
      response.status(200).json(await domainOverview(store));
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/domain",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await requireMerchantStore(request);
      const { hostname } = parseOrThrow(connectDomainSchema, request.body ?? {});
      response.status(201).json(await connectDomain(store, store.merchantId, hostname));
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/domain/check",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await requireMerchantStore(request);
      response.status(200).json(await checkDomain(store));
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/domain",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await requireMerchantStore(request);
      response.status(200).json(await removeDomain(store));
    })
  );
}
