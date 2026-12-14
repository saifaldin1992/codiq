/**
 * Ideas study ك-3 — the platform's brands.
 *
 *   owner     GET/POST /platform/brands · PUT/DELETE /platform/brands/:brandId
 *             POST /platform/brands/:brandId/logo           multipart «image»   (brand.manage)
 *   merchant  GET /merchant/stores/:storeSlug/platform-brands?q=        (catalog.products.view)
 *             PUT /merchant/stores/:storeSlug/brands/:brandId/platform-brand
 *                                                             (catalog.categories.manage)
 *   shopper   GET /market/brands/:slug · /market/brands/:slug/logo
 *             the products: GET /market/products?brand=<slug>
 */
import multer from "multer";
import type { Express, Request } from "express";
import { requirePlatformActor } from "../../auth/platform-permissions.js";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import {
  asyncRoute,
  authenticatedUpload,
  limitUpload,
  requireTrustedWriteOrigin,
  uploadLimits,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import {
  getStoreLogoBytes,
  storeImageConstraints,
} from "../../services/product-image-storage.service.js";
import { brandParamsSchema } from "../../http/schemas/store-brands.schema.js";
import {
  brandLinkSchema,
  platformBrandListSchema,
  platformBrandParamsSchema,
  platformBrandSchema,
  platformBrandSearchSchema,
} from "./schema.js";
import {
  brandLogo,
  createPlatformBrand,
  deletePlatformBrand,
  linkStoreBrand,
  listPlatformBrands,
  marketBrand,
  searchPlatformBrands,
  setPlatformBrandLogo,
  updatePlatformBrand,
} from "./service.js";

const logoUpload = multer({
  storage: multer.memoryStorage(),
  limits: uploadLimits({ fileSize: storeImageConstraints.maxBytes, files: 1 }),
});

async function guardLogoUpload(request: Request) {
  requireTrustedWriteOrigin(request);
  const { actor } = await requirePlatformActor(request, "brand.manage");
  await limitUpload("platform_brand_logo", `${actor.kind}:${actor.id}`);
}

const owner = (request: Request) => requirePlatformActor(request, "brand.manage");
const brandIdOf = (request: Request) =>
  parseOrThrow(platformBrandParamsSchema, request.params).brandId;

function registerOwnerBrandRoutes(app: Express) {
  app.get(
    "/platform/brands",
    asyncRoute(async (request, response) => {
      await owner(request);
      const query = parseOrThrow(platformBrandListSchema, request.query);
      response.status(200).json(await listPlatformBrands(query));
    })
  );
  app.post(
    "/platform/brands",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await owner(request);
      const input = parseOrThrow(platformBrandSchema, request.body ?? {});
      response.status(201).json(await createPlatformBrand(input));
    })
  );
  app.put(
    "/platform/brands/:brandId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await owner(request);
      const input = parseOrThrow(platformBrandSchema, request.body ?? {});
      response.status(200).json(await updatePlatformBrand(brandIdOf(request), input));
    })
  );
  app.delete(
    "/platform/brands/:brandId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await owner(request);
      await deletePlatformBrand(brandIdOf(request));
      response.status(204).end();
    })
  );
  app.post(
    "/platform/brands/:brandId/logo",
    authenticatedUpload(guardLogoUpload, logoUpload.single("image")),
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await owner(request);
      response.status(200).json(await setPlatformBrandLogo(brandIdOf(request), request.file));
    })
  );
}

function registerMerchantLinkRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/platform-brands",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.view");
      const { q } = parseOrThrow(platformBrandSearchSchema, request.query);
      response.status(200).json({ storeSlug: store.slug, brands: await searchPlatformBrands(q) });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/brands/:brandId/platform-brand",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.categories.manage");
      const { brandId } = parseOrThrow(brandParamsSchema, request.params);
      const { platformBrandId } = parseOrThrow(brandLinkSchema, request.body ?? {});
      response
        .status(200)
        .json({ brand: await linkStoreBrand(store.id, brandId, platformBrandId) });
    })
  );
}

export function registerPlatformBrandRoutes(app: Express) {
  registerOwnerBrandRoutes(app);
  registerMerchantLinkRoutes(app);
  app.get(
    "/market/brands/:slug",
    asyncRoute(async (request, response) => {
      response.setHeader("cache-control", "public, max-age=60, stale-while-revalidate=300");
      response.status(200).json(await marketBrand(request.params.slug));
    })
  );
  app.get(
    "/market/brands/:slug/logo",
    asyncRoute(async (request, response) => {
      const logo = await brandLogo(request.params.slug);
      const bytes = await getStoreLogoBytes(logo.objectKey);
      // Immutable: the URL carries `?v=` that changes with every upload.
      response.setHeader("cache-control", "public, max-age=31536000, immutable");
      response.status(200).contentType(logo.contentType).send(bytes);
    })
  );
}
