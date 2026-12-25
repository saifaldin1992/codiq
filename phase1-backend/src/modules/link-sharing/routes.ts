/**
 * ق-507 — the picture behind `og:image`, for whoever draws a card of a shared link. Public, as the
 * page that names it is. A store its merchant keeps out of search still shares its links; its
 * pictures only say `noindex`.
 *
 *   GET /store/:storeSlug/products/:productId/images/:imageId/share.jpg
 *   GET /store/:storeSlug/logo/share.jpg
 */
import type { Express, Response } from "express";
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { asyncRoute } from "../../http/shared.js";
import { variantObjectKey } from "../../services/image-variants.service.js";
import {
  getProductImageBytes,
  getStoreLogoBytes,
} from "../../services/product-image-storage.service.js";
import { sharePicture } from "./picture.js";

const notFound = () => new HttpError(404, "RESOURCE_NOT_FOUND", "الصورة غير موجودة.");

/** Each address changes with its picture, so what it answers is kept for a year. */
function send(response: Response, picture: Buffer, inSearch: boolean) {
  if (inSearch) response.removeHeader("x-robots-tag");
  response.type("image/jpeg").send(picture);
}

export function registerLinkSharingRoutes(app: Express) {
  app.get(
    "/store/:storeSlug/products/:productId/images/:imageId/share.jpg",
    asyncRoute(async (request, response) => {
      const { storeSlug: slug, productId, imageId: id } = request.params;
      const image = await prisma.productImage.findFirst({
        where: {
          id,
          productId,
          store: { slug, isActive: true, merchant: { isActive: true } },
          product: { isActive: true },
        },
        select: {
          objectKey: true,
          variantSet: true,
          store: { select: { searchIndexingEnabled: true } },
        },
      });
      if (!image) throw notFound();
      const key = image.variantSet ? variantObjectKey(image.objectKey, "card") : image.objectKey;
      const picture = await sharePicture(key, () => getProductImageBytes(key));
      response.setHeader("cache-control", "public, max-age=31536000, immutable");
      send(response, picture, image.store.searchIndexingEnabled);
    })
  );
  app.get(
    "/store/:storeSlug/logo/share.jpg",
    asyncRoute(async (request, response) => {
      const store = await prisma.store.findFirst({
        where: { slug: request.params.storeSlug, isActive: true, merchant: { isActive: true } },
        select: { logoObjectKey: true, searchIndexingEnabled: true },
      });
      const key = store?.logoObjectKey;
      if (!key) throw notFound();
      const picture = await sharePicture(key, () => getStoreLogoBytes(key));
      response.setHeader("cache-control", "public, max-age=31536000, immutable");
      send(response, picture, store.searchIndexingEnabled);
    })
  );
}
