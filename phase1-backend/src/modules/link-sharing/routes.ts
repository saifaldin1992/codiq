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
import { dbForStore } from "../../db/tenant-router.js";
import { asyncRoute } from "../../http/shared.js";
import { variantObjectKey } from "../../services/image-variants.service.js";
import {
  getProductImageBytes,
  getStoreLogoBytes,
} from "../../services/product-image-storage.service.js";
import { logoOnColour } from "../../services/logo-on-colour.js";
import { drawnAccent } from "../../services/storefront-theme.js";
import { SHARE_SIDE, sharePicture } from "./picture.js";

const SEARCH = { searchIndexingEnabled: true } as const;
/** A store that sells: a disabled one, or a disabled merchant's, shows no picture. */
const open = (slug: string) => ({
  slug,
  isActive: true,
  merchant: { isActive: true },
});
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
      const store = await prisma.store.findFirst({
        where: open(slug),
        select: { id: true, ...SEARCH },
      });
      if (!store) throw notFound();
      const db = await dbForStore(store.id);
      const image = await db.productImage.findFirst({
        where: { id, productId, storeId: store.id, product: { isActive: true } },
        select: { objectKey: true, variantSet: true },
      });
      if (!image) throw notFound();
      const key = image.variantSet ? variantObjectKey(image.objectKey, "card") : image.objectKey;
      const picture = await sharePicture(key, () => getProductImageBytes(key));
      response.setHeader("cache-control", "public, max-age=31536000, immutable");
      send(response, picture, store.searchIndexingEnabled);
    })
  );
  app.get(
    "/store/:storeSlug/logo/share.jpg",
    asyncRoute(async (request, response) => {
      const store = await prisma.store.findFirst({
        where: open(request.params.storeSlug),
        select: { logoObjectKey: true, themeAccent: true, ...SEARCH },
      });
      const key = store?.logoObjectKey;
      if (!key) throw notFound();
      const picture = await logoOnColour(
        { objectKey: key, read: () => getStoreLogoBytes(key) },
        drawnAccent(store.themeAccent),
        { side: SHARE_SIDE, format: "jpeg" }
      );
      response.setHeader("cache-control", "public, max-age=31536000, immutable");
      send(response, picture, store.searchIndexingEnabled);
    })
  );
}
