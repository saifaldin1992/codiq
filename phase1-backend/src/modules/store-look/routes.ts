/**
 * ق-509 — «هوية متجري».
 *
 *   merchant  GET  /merchant/stores/:storeSlug/look                     (settings.manage)
 *             POST /merchant/stores/:storeSlug/look      one save: colour, font and the pictures
 *   shopper   GET  /store/:storeSlug/cover · /store/:storeSlug/icon.png
 */
import type { Express, Request, Response } from "express";
import multer from "multer";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import {
  asyncRoute,
  authenticatedUpload,
  limitUpload,
  requireTrustedWriteOrigin,
  resolveStorefrontStore,
  uploadLimits,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { storeImageConstraints } from "../../services/product-image-storage.service.js";
import { storeLookSchema } from "./schema.js";
import { LOOK_PICTURES, saveStoreLook, storeAppIcon, storeCover, storeLook } from "./service.js";

type UploadedFile = globalThis.Express.Multer.File;

/** Memory storage: a picture is checked from its BYTES before it is stored. */
const pictures = multer({
  storage: multer.memoryStorage(),
  limits: uploadLimits({ fileSize: storeImageConstraints.maxBytes, files: LOOK_PICTURES.length }),
}).fields(LOOK_PICTURES.map((name) => ({ name, maxCount: 1 })));

/** 19-د: settings.manage is proven before multer buffers a byte (`authenticatedUpload`). */
async function guardUpload(request: Request) {
  requireTrustedWriteOrigin(request);
  const { store, actor } = await requireStoreActor(request, "settings.manage");
  await limitUpload("store_look_upload", `${store.id}:${actor.kind}:${actor.id}`);
}

type ReadPicture = (storeId: string) => Promise<{ bytes: Buffer; contentType: string }>;

/** The address the store hands out changes with the picture (store-pictures.ts). */
const KEEP = "public, max-age=31536000, immutable";

async function sendPicture(
  request: Request,
  response: Response,
  picture: ReadPicture,
  headers: Record<string, string>
) {
  const store = await resolveStorefrontStore(request.params.storeSlug);
  const { bytes, contentType } = await picture(store.id);
  // After the picture is read: a 404 must not be kept for a year.
  response.set(headers).status(200).contentType(contentType).send(bytes);
}

function registerShopperPictures(app: Express) {
  app.get(
    "/store/:storeSlug/cover",
    asyncRoute((request, response) =>
      sendPicture(request, response, storeCover, { "cache-control": KEEP })
    )
  );
  app.get(
    "/store/:storeSlug/icon.png",
    asyncRoute((request, response) =>
      sendPicture(request, response, storeAppIcon, { "cache-control": KEEP })
    )
  );
}

export function registerStoreLookRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/look",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "settings.manage");
      response.status(200).json(await storeLook(store.id));
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/look",
    authenticatedUpload(guardUpload, pictures),
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      const input = parseOrThrow(storeLookSchema, request.body ?? {});
      const sent = (request.files ?? {}) as Record<string, UploadedFile[] | undefined>;
      const files = Object.fromEntries(LOOK_PICTURES.map((name) => [name, sent[name]?.[0]]));
      response.status(200).json(await saveStoreLook(store, input, files));
    })
  );
  registerShopperPictures(app);
}
