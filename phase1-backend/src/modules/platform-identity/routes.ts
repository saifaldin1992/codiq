/**
 * ق-508 — Codiq's own look.
 *
 *   anyone  GET  /public/brand · GET /public/brand/logo/:objectKey     the uploaded logo or icon
 *   owner   GET  /platform/look                                    (brand.manage)
 *           POST /platform/look                                    publishes the next version
 *           POST /platform/look/versions/:version/restore          brings an earlier one back
 */
import type { Express, Request } from "express";
import multer from "multer";
import { requirePlatformActor } from "../../auth/platform-permissions.js";
import {
  asyncRoute,
  authenticatedUpload,
  cachePublicStorefront,
  limitUpload,
  requireTrustedWriteOrigin,
  uploadLimits,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { pictureLimits } from "./pictures.js";
import { identityPublishSchema, identityVersionSchema } from "./schema.js";
import {
  identityAdmin,
  publicBrand,
  publishIdentity,
  restoreIdentity,
  servedPicture,
} from "./service.js";

type UploadedFile = globalThis.Express.Multer.File;

/** Memory storage: a picture is checked from its BYTES before it is stored. */
const pictures = multer({
  storage: multer.memoryStorage(),
  limits: uploadLimits({ fileSize: pictureLimits.maxBytes, files: 2 }),
}).fields([
  { name: "logo", maxCount: 1 },
  { name: "icon", maxCount: 1 },
]);

/** 19-د: brand.manage is proven before multer buffers a byte (`authenticatedUpload`). */
async function guardUpload(request: Request) {
  requireTrustedWriteOrigin(request);
  const { actor } = await requirePlatformActor(request, "brand.manage");
  await limitUpload("platform_logo_upload", `${actor.kind}:${actor.id}`);
}

function registerPublicBrand(app: Express) {
  app.get(
    "/public/brand",
    asyncRoute(async (_request, response) => {
      const brand = await publicBrand();
      cachePublicStorefront(response);
      response.status(200).json(brand);
    })
  );
  app.get(
    "/public/brand/logo/:objectKey(*)",
    asyncRoute(async (request, response) => {
      const { body, contentType } = await servedPicture(request.params.objectKey);
      // The key carries the version, so the bytes at a given URL never change and
      // may be cached hard. Changing the logo mints a new URL.
      response.setHeader("cache-control", "public, max-age=31536000, immutable");
      response.setHeader("content-type", contentType);
      /**
       * 19-د (OUTPUT-SAFETY) — an uploaded logo may be an SVG, and an SVG is not a
       * picture: it is a SCRIPT-BEARING DOCUMENT. These bytes are proxied through
       * the app, so they leave the SAME origin that serves the dashboards and
       * carries `codiq_session` (path "/"). One top-level navigation to this URL
       * — a link a colleague sends, or «open image in new tab» — used to render
       * the uploader's `<script>` as the visitor, turning the delegable
       * `brand.manage` permission into every action the victim can perform.
       * `X-Content-Type-Options: nosniff` never helped, because the declared type
       * IS the real one.
       *
       * Three headers, set HERE on the response rather than in any global policy,
       * because this is the one route in the platform that serves bytes a person
       * uploaded:
       *   - `attachment` makes a top-level navigation DOWNLOAD the file instead of
       *     rendering it. Browsers ignore Content-Disposition for `<img src>`
       *     subresource loads, so BrandMark keeps drawing the logo on every
       *     surface — the legitimate use is untouched.
       *   - the per-response CSP leaves no script to run even if some client
       *     renders the document anyway; `style-src` stays inline so a legitimate
       *     SVG still looks right when the owner opens the downloaded file.
       *   - nosniff again, on the response itself, so it cannot be lost.
       * Headers rather than an upload-time filter, because this also covers the
       * bytes already sitting in the bucket, which no new filter could reach.
       */
      response.setHeader(
        "content-disposition",
        `attachment; filename="${contentType === "image/svg+xml" ? "logo.svg" : "logo.png"}"`
      );
      response.setHeader(
        "content-security-policy",
        "default-src 'none'; style-src 'unsafe-inline'"
      );
      response.setHeader("x-content-type-options", "nosniff");
      response.status(200).end(Buffer.from(body));
    })
  );
}

export function registerPlatformIdentityRoutes(app: Express) {
  registerPublicBrand(app);
  app.get(
    "/platform/look",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "brand.manage");
      response.status(200).json(await identityAdmin());
    })
  );
  app.post(
    "/platform/look",
    authenticatedUpload(guardUpload, pictures),
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "brand.manage");
      const input = parseOrThrow(identityPublishSchema, request.body ?? {});
      const sent = (request.files ?? {}) as Record<string, UploadedFile[] | undefined>;
      const files = { logo: sent.logo?.[0], icon: sent.icon?.[0] };
      response.status(200).json(await publishIdentity(actor, input, files, new Date()));
    })
  );
  app.post(
    "/platform/look/versions/:version/restore",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "brand.manage");
      const version = parseOrThrow(identityVersionSchema, request.params.version);
      response.status(200).json(await restoreIdentity(actor, version));
    })
  );
}
