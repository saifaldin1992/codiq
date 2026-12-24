/**
 * Ideas study ح-6 — the store's full copy, one download. The OWNER only: the file carries every
 * customer's phone and the whole ledger, more than any one staff permission was ever granted, so
 * no combination of permissions stands in for owning the store. Two copies a day: each one reads
 * the whole store. A copy that was not made is not one of them.
 */
import type { Express, Request, Response } from "express";
import { HttpError } from "../../auth/auth.errors.js";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { isOwnerInPerson } from "../../auth/api-key-actor.js";
import { assertCapabilityAvailable } from "../../services/availability.service.js";
import { largeUpload, sendFile, uploadedRoute } from "../../http/large-uploads.js";
import { copyTurn, fullStoreExport } from "../../services/export/full-export.js";
import { RESTORE_UPLOAD_BYTES, restoreStoreCopy } from "../../services/export/restore.js";
import { writeProductsFile, writeReadyFile } from "../../services/product-sheet/files.js";
import { withWorkFile } from "../../services/work/files.js";
import {
  clearStorefrontRateLimit,
  countStorefrontAttempt,
  refundStorefrontRateLimit,
} from "../../services/storefront/rate-limit.js";
import {
  asyncRoute,
  authenticatedUpload,
  limitUpload,
  requireTrustedWriteOrigin,
} from "../../http/shared.js";
import { savedRepliesSheet } from "../messaging/saved-replies.js";
import { restoreBundles } from "../product-bundles/restore.js";

const copyUpload = largeUpload({ fileSize: RESTORE_UPLOAD_BYTES, files: 1 });

/** The owner of the store and nobody else — the copy is his, and restore writes his catalog. */
async function requireOwner(request: Request) {
  const { store, actor } = await requireStoreActor(request, "settings.manage");
  if (!isOwnerInPerson(actor))
    throw new HttpError(403, "STAFF_PERMISSION_DENIED", "النسخة الكاملة لصاحب المتجر وحده.");
  return store;
}

const COPIES_A_DAY = 2;

/** One of the day's two copies; a copy that fails is given back. */
async function oneOfToday<Made>(storeId: string, make: () => Promise<Made>): Promise<Made> {
  const copies = { scope: "store_full_export", rawKey: storeId };
  const nth = await countStorefrontAttempt({ ...copies, windowMs: 24 * 60 * 60 * 1000 });
  if (nth > COPIES_A_DAY)
    throw new HttpError(
      429,
      "RATE_LIMITED",
      "نزّلت نسختين كاملتين خلال ٢٤ ساعة. يمكنك تنزيل نسخة جديدة بعدها."
    );
  try {
    return await make();
  } catch (error) {
    await (nth > 1 ? refundStorefrontRateLimit(copies) : clearStorefrontRateLimit(copies));
    throw error;
  }
}

/** ق-495: a workbook, written to a file of its own and sent at the visitor's pace. */
const sendWorkbook = (response: Response, name: string, write: (path: string) => Promise<void>) =>
  withWorkFile(async (path) => {
    await write(path);
    response.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("Content-Disposition", `attachment; filename="${name}.xlsx"`);
    await sendFile(response, path);
  });

function registerProductFiles(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/export/products.xlsx",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.view");
      await assertCapabilityAvailable("data.csv", store);
      await sendWorkbook(response, `products-${store.slug}`, (path) =>
        writeProductsFile(store.id, path)
      );
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/export/products-ready.xlsx",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.create");
      await assertCapabilityAvailable("data.csv", store);
      await sendWorkbook(response, "products-ready", writeReadyFile);
    })
  );
}

export function registerStoreExportRoutes(app: Express) {
  registerProductFiles(app);
  app.get(
    "/merchant/stores/:storeSlug/export/full.zip",
    asyncRoute(async (request, response) => {
      const store = await requireOwner(request);
      await assertCapabilityAvailable("data.csv", store);
      await withWorkFile(async (path) => {
        await oneOfToday(store.id, () =>
          copyTurn(() => fullStoreExport(store.id, path, [savedRepliesSheet]))
        );
        const day = new Date().toISOString().slice(0, 10);
        response.setHeader("Content-Type", "application/zip");
        response.setHeader("Cache-Control", "private, no-store");
        response.setHeader(
          "Content-Disposition",
          `attachment; filename="codiq-${store.slug}-${day}.zip"`
        );
        await sendFile(response, path);
      });
    })
  );
  // ح-6: «استعادة من نسخة» — the missing products and their pictures back from his own copy.
  app.post(
    "/merchant/stores/:storeSlug/export/restore",
    authenticatedUpload(async (request) => {
      requireTrustedWriteOrigin(request);
      const store = await requireOwner(request);
      await assertCapabilityAvailable("data.csv", store);
      await limitUpload("store_restore", store.id);
    }, copyUpload.single("file")),
    uploadedRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await requireOwner(request);
      await assertCapabilityAvailable("data.csv", store);
      const copy = request.file;
      if (!copy?.size) throw new HttpError(422, "RESTORE_FILE_REQUIRED", "أرفق ملف النسخة (ZIP).");
      const dryRun = request.query.dryRun === "true";
      const result = await copyTurn(() =>
        restoreStoreCopy(store, copy.path, { dryRun, restoreBundles })
      );
      if ("rejected" in result)
        throw new HttpError(
          422,
          "CSV_VALIDATION_FAILED",
          "لم يُستعَد شيء — في منتجات النسخة صفوف مرفوضة، وهي معلّمة في المعاينة.",
          { validation: result }
        );
      response.status(dryRun ? 200 : 201).json(result);
    })
  );
}
