/**
 * Platform legal pages.
 *
 *   anyone  GET /legal/:kind(?version=N)         terms · privacy · merchant_terms
 *   owner   GET /platform/legal · PUT /platform/legal/:kind   (brand.manage)
 */
import type { Express } from "express";
import { asyncRoute, cachePublicStorefront, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { requirePlatformActor } from "../../auth/platform-permissions.js";
import { legalAdmin, publicLegalDocument, publishLegalDocument } from "./service.js";
import { legalKindSchema, legalPublishSchema, legalVersionQuerySchema } from "./schema.js";

export function registerPlatformLegalRoutes(app: Express) {
  app.get(
    "/legal/:kind",
    asyncRoute(async (request, response) => {
      const kind = parseOrThrow(legalKindSchema, request.params.kind);
      const { version } = parseOrThrow(legalVersionQuerySchema, request.query);
      const document = await publicLegalDocument(kind, version);
      cachePublicStorefront(response);
      response.status(200).json(document);
    })
  );
  app.get(
    "/platform/legal",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "brand.manage");
      response.status(200).json(await legalAdmin());
    })
  );
  app.put(
    "/platform/legal/:kind",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "brand.manage");
      const kind = parseOrThrow(legalKindSchema, request.params.kind);
      const input = parseOrThrow(legalPublishSchema, request.body ?? {});
      response.status(200).json(await publishLegalDocument(kind, input, actor));
    })
  );
}
