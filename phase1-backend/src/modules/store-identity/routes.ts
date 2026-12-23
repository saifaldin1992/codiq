/**
 * Ideas study ل-6 (ق-289) — identity verification.
 *
 *   merchant   GET  /merchant/stores/:storeSlug/identity            (settings.manage)
 *              POST /merchant/stores/:storeSlug/identity            multipart: image + fields
 *   owner      GET  /platform/identity?filter=pending|unverified|verified
 *              GET  /platform/identity/requests/:requestId/document  (only while it waits)
 *              POST /platform/identity/requests/:requestId/decision
 *              POST /platform/identity/stores/:storeId/verify         (no document, ق-434)
 *
 * The owner, not his staff: ق-289 says the owner sees the documents, and only he does.
 */
import multer from "multer";
import type { Express, Request } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import {
  asyncRoute,
  authenticatedUpload,
  limitUpload,
  requirePlatformOwner,
  requireTrustedWriteOrigin,
  uploadLimits,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { storeImageConstraints } from "../../services/product-image-storage.service.js";
import { identityQueue } from "./queue.js";
import {
  identityDecisionSchema,
  identityQueueSchema,
  identityRequestParamsSchema,
  identityStoreParamsSchema,
  identitySubmitSchema,
} from "./schema.js";
import {
  decideIdentity,
  identityDocument,
  storeIdentity,
  submitIdentity,
  verifyWithoutDocument,
} from "./service.js";

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: uploadLimits({ fileSize: storeImageConstraints.maxBytes, files: 1 }),
});

async function guardMerchantUpload(request: Request) {
  requireTrustedWriteOrigin(request);
  const { store, actor } = await requireStoreActor(request, "settings.manage");
  await limitUpload("identity_upload", `${store.id}:${actor.id}`);
}

function registerMerchantIdentityRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/identity",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "settings.manage");
      response.status(200).json({ identity: await storeIdentity(store.id) });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/identity",
    authenticatedUpload(guardMerchantUpload, documentUpload.single("image")),
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      const input = parseOrThrow(identitySubmitSchema, request.body ?? {});
      response.status(201).json(await submitIdentity(store.id, input, request.file));
    })
  );
}

export function registerStoreIdentityRoutes(app: Express) {
  registerMerchantIdentityRoutes(app);
  app.get(
    "/platform/identity",
    asyncRoute(async (request, response) => {
      await requirePlatformOwner(request);
      const query = parseOrThrow(identityQueueSchema, request.query);
      response.status(200).json(await identityQueue(query));
    })
  );
  app.get(
    "/platform/identity/requests/:requestId/document",
    asyncRoute(async (request, response) => {
      await requirePlatformOwner(request);
      const { requestId } = parseOrThrow(identityRequestParamsSchema, request.params);
      const document = await identityDocument(requestId);
      // never cached anywhere: it is deleted at the decision and must not outlive it
      response.setHeader("cache-control", "no-store");
      response.setHeader("content-disposition", "inline");
      response.status(200).contentType(document.contentType).send(Buffer.from(document.bytes));
    })
  );
  app.post(
    "/platform/identity/requests/:requestId/decision",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const owner = await requirePlatformOwner(request);
      const { requestId } = parseOrThrow(identityRequestParamsSchema, request.params);
      const input = parseOrThrow(identityDecisionSchema, request.body ?? {});
      response.status(200).json(await decideIdentity(requestId, input, owner.subjectId));
    })
  );
  app.post(
    "/platform/identity/stores/:storeId/verify",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const owner = await requirePlatformOwner(request);
      const { storeId } = parseOrThrow(identityStoreParamsSchema, request.params);
      response.status(200).json(await verifyWithoutDocument(storeId, owner.subjectId));
    })
  );
}
