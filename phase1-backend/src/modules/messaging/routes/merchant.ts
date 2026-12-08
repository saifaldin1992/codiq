/**
 * Messaging ر-ب — the merchant's side of the platform channel. The conversation is the STORE's,
 * reached through its slug under `requireMerchantStore` (its owner, no employee); the
 * announcements are the merchant's own, whichever of his stores he is looking from.
 */
import type { Express } from "express";
import {
  asyncRoute,
  requireMerchantSession,
  requireMerchantStore,
  requireTrustedWriteOrigin,
} from "../../../http/shared.js";
import { parseOrThrow } from "../../../http/validate.js";
import { markBroadcastRead, merchantBroadcasts } from "../broadcasts.js";
import { storeThread, storeWrite } from "../platform-desk.js";
import { pageQuerySchema, platformSendSchema, threadQuerySchema } from "../schema.js";

export function registerMerchantMessageRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/platform-thread",
    asyncRoute(async (request, response) => {
      const store = await requireMerchantStore(request);
      const query = parseOrThrow(threadQuerySchema, request.query);
      response.status(200).json({ storeSlug: store.slug, ...(await storeThread(store.id, query)) });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/platform-thread",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await requireMerchantStore(request);
      const { body } = parseOrThrow(platformSendSchema, request.body ?? {});
      response.status(201).json(await storeWrite(store, body));
    })
  );
  app.get(
    "/merchant/broadcasts",
    asyncRoute(async (request, response) => {
      const claims = await requireMerchantSession(request);
      const query = parseOrThrow(pageQuerySchema, request.query);
      response.status(200).json(await merchantBroadcasts(claims.subjectId, query));
    })
  );
  app.post(
    "/merchant/broadcasts/:broadcastId/read",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const claims = await requireMerchantSession(request);
      response
        .status(200)
        .json(await markBroadcastRead(claims.subjectId, request.params.broadcastId));
    })
  );
}
