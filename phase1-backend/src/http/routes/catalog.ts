// The express Express type is imported under an alias here: this module's image
// upload handler references the global Express.Multer.File namespace type, which
// a named `Express` import would shadow.
import type { Express as ExpressApp } from "express";
import { assertCapabilityAvailable } from "../../services/availability.service.js";
import multer from "multer";
import { HttpError } from "../../auth/auth.errors.js";
import { assertMayStock, requireStoreActor } from "../../auth/staff-permissions.js";
import { prisma } from "../../db/prisma.js";
import {
  commitProductsImport,
  exportProductsCsv,
  validateProductsCsv,
} from "../../services/csv-transfer.service.js";
import {
  adjustInventory,
  adjustVariantInventory,
  createCategory,
  createProduct,
  createVariant,
  deleteCategory,
  deleteProduct,
  deleteVariant,
  listProducts,
  listVariants,
  productInclude,
  productPayload,
  updateCategory,
  updateProduct,
  updateVariant,
} from "../../services/product-catalog.service.js";
import { duplicateProduct } from "../../services/product-copy.service.js";
import { listCategories } from "../../services/store-categories.js";
import { addProductImages, productImageForStore } from "../../services/product-images.service.js";
import {
  getProductImageBytes,
  productImageConstraints,
  refusedPicture,
} from "../../services/product-image-storage.service.js";
import {
  DEFAULT_SERVED_VARIANT,
  isVariantName,
  variantObjectKey,
} from "../../services/image-variants.service.js";
import { listInventoryMovements } from "../../services/inventory-movements.service.js";
import { LIVE } from "../../services/soft-delete/constants.js";
import { catalogProductSearchQuerySchema } from "../schemas/search.schema.js";
import {
  createCategorySchema,
  createProductSchema,
  createVariantSchema,
  inventoryAdjustmentSchema,
  updateCategorySchema,
  updateProductSchema,
  updateVariantSchema,
} from "../schemas/catalog.schema.js";
import { largeUpload, sendRows, uploadedRoute } from "../large-uploads.js";
import { parseOrThrow } from "../validate.js";
import {
  asyncRoute,
  authenticatedUpload,
  limitUpload,
  uploadLimits,
  requireTrustedWriteOrigin,
} from "../shared.js";

const productImageUpload = largeUpload({
  fileSize: productImageConstraints.maxBytes,
  files: 8,
  fileFilter: (_request, file, callback) => {
    if (productImageConstraints.allowedContentTypes.has(file.mimetype)) callback(null, true);
    else callback(refusedPicture("INVALID_PRODUCT_IMAGE", file, "اختر صورة JPEG أو PNG أو WebP."));
  },
});

// Phase 20B-3 (D-25): CSV import rides multer memory storage with a 2 MB cap —
// far above the 2000-row limit the service enforces on the parsed rows.
const csvImportUpload = multer({
  storage: multer.memoryStorage(),
  limits: uploadLimits({ fileSize: 2 * 1024 * 1024, files: 1 }),
});

/**
 * 19-د (ATTACK-SURFACE): the authorization that runs BEFORE multer buffers a
 * byte. See `authenticatedUpload` in http/shared.ts for why the order is the
 * whole point. The rate-limit key is the ACTOR, not the address — the ceiling
 * has to survive an attacker who changes IP, and it must not let one busy shop
 * on a shared connection lock out its neighbour.
 */
async function guardCatalogUpload(
  request: import("express").Request,
  permission: Parameters<typeof requireStoreActor>[1],
  scope: string
) {
  requireTrustedWriteOrigin(request);
  const { store, actor } = await requireStoreActor(request, permission);
  await limitUpload(scope, `${store.id}:${actor.kind}:${actor.id}`);
}

export function registerCatalogRoutes(app: ExpressApp) {
  app.get(
    "/merchant/stores/:storeSlug/catalog/categories",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.view");
      response
        .status(200)
        .json({ storeSlug: store.slug, categories: await listCategories(store) });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/catalog/categories",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.categories.manage");
      response.status(201).json({
        category: await createCategory(
          store.id,
          parseOrThrow(createCategorySchema, request.body ?? {})
        ),
      });
    })
  );
  app.patch(
    "/merchant/stores/:storeSlug/catalog/categories/:categoryId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.categories.manage");
      response.status(200).json({
        category: await updateCategory(
          store.id,
          request.params.categoryId,
          parseOrThrow(updateCategorySchema, request.body ?? {})
        ),
      });
    })
  );
  // PG-2: the two deletes below answer 200 with { id, deletedAt, purgeAt } instead
  // of a bare 204. The client needs `purgeAt` for «يُحذف نهائياً بعد ١٢ يوماً» and
  // the id for the «تراجع» button that calls restore straight back.
  app.delete(
    "/merchant/stores/:storeSlug/catalog/categories/:categoryId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, actor } = await requireStoreActor(request, "catalog.categories.manage");
      response.status(200).json(await deleteCategory(store.id, request.params.categoryId, actor));
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/catalog/products",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.view");
      // PG-6 `q`, ك-9 `categoryId` and ل-10 `status` land with a schema; `limit`, `cursor` and
      // `lowStock` keep their pre-existing clamping, which 20-2 unifies everywhere at once.
      const { q, ...narrow } = parseOrThrow(catalogProductSearchQuerySchema, request.query);
      const filter = { ...narrow, lowStockOnly: request.query.lowStock === "true" };
      const { limit, cursor } = request.query;
      const page = await listProducts(store.id, limit, cursor, filter, q);
      response.status(200).json({ storeSlug: store.slug, ...page });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/catalog/products",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.create");
      response.status(201).json({
        product: await createProduct(
          store.id,
          parseOrThrow(createProductSchema, request.body ?? {})
        ),
      });
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/catalog/products/:productId",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.view");
      // read the product as every catalog write returns it (ك-3: with its brand)
      const product = await prisma.product.findFirst({
        where: { id: request.params.productId, storeId: store.id, ...LIVE },
        include: productInclude,
      });
      if (!product)
        throw new HttpError(404, "RESOURCE_NOT_FOUND", "المنتج غير موجود في هذا المتجر.");
      response.status(200).json({ product: productPayload(product) });
    })
  );
  app.patch(
    "/merchant/stores/:storeSlug/catalog/products/:productId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      response.status(200).json({
        product: await updateProduct(
          store.id,
          request.params.productId,
          parseOrThrow(updateProductSchema, request.body ?? {})
        ),
      });
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/catalog/products/:productId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, actor } = await requireStoreActor(request, "catalog.products.delete");
      response.status(200).json(await deleteProduct(store.id, request.params.productId, actor));
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/catalog/products/:productId/inventory",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, actor } = await requireStoreActor(request, "inventory.update");
      response.status(200).json({
        product: await adjustInventory(store.id, request.params.productId, {
          ...parseOrThrow(inventoryAdjustmentSchema, request.body ?? {}),
          by: actor,
        }),
      });
    })
  );
  // ق-176: the movement log, READ. Written in thirteen places since phase 7 and
  // read in none — the delete sheet promised it was kept forever, and it was,
  // behind no door. `inventory.update` because the reader is whoever adjusts
  // stock and needs to see why it moved; store staff hold it too.
  app.get(
    "/merchant/stores/:storeSlug/inventory/movements",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "inventory.update");
      response.status(200).json({
        storeSlug: store.slug,
        ...(await listInventoryMovements(
          store.id,
          request.query.limit,
          request.query.cursor,
          request.query.productId,
          request.query.q
        )),
      });
    })
  );
  // Phase 20A: variant management. Variants are part of the product offering, so
  // create/update ride catalog.products.update, deletion rides catalog.products.delete,
  // and stock adjustments ride inventory.update — the same codes the matrix already enforces.
  app.get(
    "/merchant/stores/:storeSlug/catalog/products/:productId/variants",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.view");
      response
        .status(200)
        .json({ variants: await listVariants(store.id, request.params.productId) });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/catalog/products/:productId/variants",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, permissions } = await requireStoreActor(request, "catalog.products.update");
      const body = parseOrThrow(createVariantSchema, request.body ?? {});
      assertMayStock(permissions, body.stockQuantity);
      response
        .status(201)
        .json({ variant: await createVariant(store.id, request.params.productId, body) });
    })
  );
  app.patch(
    "/merchant/stores/:storeSlug/catalog/products/:productId/variants/:variantId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      response.status(200).json({
        variant: await updateVariant(
          store.id,
          request.params.productId,
          request.params.variantId,
          parseOrThrow(updateVariantSchema, request.body ?? {})
        ),
      });
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/catalog/products/:productId/variants/:variantId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.delete");
      await deleteVariant(store.id, request.params.productId, request.params.variantId);
      response.status(204).end();
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/catalog/products/:productId/variants/:variantId/inventory",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, actor } = await requireStoreActor(request, "inventory.update");
      response.status(200).json({
        variant: await adjustVariantInventory(
          store.id,
          request.params.productId,
          request.params.variantId,
          { ...parseOrThrow(inventoryAdjustmentSchema, request.body ?? {}), by: actor }
        ),
      });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/catalog/products/:productId/images",
    authenticatedUpload(
      (request) => guardCatalogUpload(request, "catalog.products.update", "product_image_upload"),
      productImageUpload.array("images", 8)
    ),
    uploadedRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const files = Array.isArray(request.files) ? request.files : [];
      if (!files.length)
        throw new HttpError(422, "INVALID_PRODUCT_IMAGE", "أرفق صورة واحدة على الأقل.");
      response
        .status(201)
        .json({ images: await addProductImages(store.id, request.params.productId, files) });
    })
  );
  // ق-238: the merchant's own catalog grid is a grid of cards too — it was
  // pulling full-size originals to draw thumbnails. Same `?v=` contract as the
  // storefront, same default. No cache header here on purpose: this answer is
  // behind a session, and ق-230 stamps `no-store` on anything that carries one.
  app.get(
    "/merchant/stores/:storeSlug/catalog/products/:productId/images/:imageId",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.view");
      const image = await productImageForStore(
        store.id,
        request.params.productId,
        request.params.imageId
      );
      const variant = isVariantName(request.query.v) ? request.query.v : DEFAULT_SERVED_VARIANT;
      const objectKey = image.variantSet
        ? variantObjectKey(image.objectKey, variant)
        : image.objectKey;
      response.type(image.contentType).send(await getProductImageBytes(objectKey));
    })
  );
  // ---------- Phase 20B-3 (D-25): CSV import/export — appended after every
  // pre-existing route; the paths (`catalog/import/…`, `catalog/export/…`) share
  // no pattern with the routes above, so the legacy matching order is intact.
  app.post(
    "/merchant/stores/:storeSlug/catalog/import/products",
    authenticatedUpload(
      (request) => guardCatalogUpload(request, "catalog.products.create", "csv_import_upload"),
      csvImportUpload.single("file")
    ),
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.create");
      await assertCapabilityAvailable("data.csv", store);
      if (!request.file?.buffer?.length)
        throw new HttpError(422, "CSV_FILE_REQUIRED", "أرفق ملف المنتجات.");
      const validation = await validateProductsCsv(store.id, request.file.buffer);
      const preview = {
        totalRows: validation.totalRows,
        newProducts: validation.newProducts,
        newVariants: validation.newVariants,
        errors: validation.errors,
      };
      if (request.query.dryRun === "true") {
        response.status(200).json({ dryRun: true, ...preview });
        return;
      }
      if (validation.errors.length) {
        // All-or-nothing (decision §8.8): a single bad row rejects the whole file
        // with the same row-error shape the mandatory preview shows — zero writes.
        response.status(422).json({
          error: {
            code: "CSV_VALIDATION_FAILED",
            message: "لم يدخل من الملف شيء. أصلِح الأسطر المعلّمة، ثم أعِد المحاولة.",
          },
          validation: preview,
        });
        return;
      }
      const result = await commitProductsImport(store.id, validation);
      response.status(201).json({ dryRun: false, totalRows: validation.totalRows, ...result });
    })
  );
  // ---------- MD-1: «نسخ منتج بنقرة». Appended after every pre-existing route;
  // the `…/products/:productId/duplicate` path shares no pattern with the routes
  // above, so the legacy matching order is intact. Creating a product is the
  // effect, so the guard is catalog.products.create.
  app.post(
    "/merchant/stores/:storeSlug/catalog/products/:productId/duplicate",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.create");
      response
        .status(201)
        .json({ product: await duplicateProduct(store.id, request.params.productId) });
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/catalog/export/products.csv",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.view");
      response.setHeader("Content-Type", "text/csv; charset=utf-8");
      await assertCapabilityAvailable("data.csv", store);
      response.setHeader(
        "Content-Disposition",
        `attachment; filename="products-${store.slug}.csv"`
      );
      await sendRows(response, (write) => exportProductsCsv(store.id, write));
    })
  );
}
