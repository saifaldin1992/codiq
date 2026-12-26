/**
 * ق-538 — «وكيل معتمد».
 *
 *   merchant   POST /merchant/stores/:storeSlug/brands/:brandId/agency   multipart: image + endsOn
 *   owner      GET  /platform/brand-agencies?filter=pending|approved
 *              GET  /platform/brand-agencies/:agencyId/paper             (only while it waits)
 *              POST /platform/brand-agencies/:agencyId/answer
 *
 * The merchant reads where a brand stands in the store's list of brands. The owner answers, not
 * the owner's staff: it is a document, as in ق-289.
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
import { showDocument } from "../store-identity/document.js";
import { agencyPaper, agencyQueue, answerAgency } from "./answer.js";
import { sendAgencyPaper } from "./papers.js";
import {
  agencyAnswerSchema,
  agencyBrandSchema,
  agencyPaperSchema,
  agencyParamsSchema,
  agencyQueueSchema,
} from "./schema.js";

const paperUpload = multer({
  storage: multer.memoryStorage(),
  limits: uploadLimits({ fileSize: storeImageConstraints.maxBytes, files: 1 }),
});

async function guardPaper(request: Request) {
  requireTrustedWriteOrigin(request);
  const { store, actor } = await requireStoreActor(request, "catalog.categories.manage");
  await limitUpload("agency_paper", `${store.id}:${actor.id}`);
}

export function registerBrandAgencyRoutes(app: Express) {
  app.post(
    "/merchant/stores/:storeSlug/brands/:brandId/agency",
    authenticatedUpload(guardPaper, paperUpload.single("image")),
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.categories.manage");
      const { brandId } = parseOrThrow(agencyBrandSchema, request.params);
      const { endsOn } = parseOrThrow(agencyPaperSchema, request.body ?? {});
      await sendAgencyPaper(store.id, brandId, endsOn, request.file);
      response.status(201).json({ sent: true });
    })
  );
  app.get(
    "/platform/brand-agencies",
    asyncRoute(async (request, response) => {
      await requirePlatformOwner(request);
      const query = parseOrThrow(agencyQueueSchema, request.query);
      response.status(200).json(await agencyQueue(query));
    })
  );
  app.get(
    "/platform/brand-agencies/:agencyId/paper",
    asyncRoute(async (request, response) => {
      await requirePlatformOwner(request);
      const { agencyId } = parseOrThrow(agencyParamsSchema, request.params);
      showDocument(response, await agencyPaper(agencyId));
    })
  );
  app.post(
    "/platform/brand-agencies/:agencyId/answer",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const owner = await requirePlatformOwner(request);
      const { agencyId } = parseOrThrow(agencyParamsSchema, request.params);
      const input = parseOrThrow(agencyAnswerSchema, request.body ?? {});
      response.status(200).json(await answerAgency(agencyId, input, owner.subjectId));
    })
  );
}
