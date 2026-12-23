/**
 * Ideas study ح-6 — the store's full copy, one download. The OWNER only: the file carries every
 * customer's phone and the whole ledger, more than any one staff permission was ever granted, so
 * no combination of permissions stands in for owning the store. Throttled: each download reads
 * the whole store.
 */
import type { Express, Request } from "express";
import { HttpError } from "../../auth/auth.errors.js";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { isOwnerInPerson } from "../../auth/api-key-actor.js";
import { assertCapabilityAvailable } from "../../services/availability.service.js";
import { largeUpload, sendFile, uploadedRoute } from "../../http/large-uploads.js";
import { copyTurn, fullStoreExport } from "../../services/export/full-export.js";
import { RESTORE_UPLOAD_BYTES, restoreStoreCopy } from "../../services/export/restore.js";
import { withWorkFile } from "../../services/work/files.js";
import {
  asyncRoute,
  authenticatedUpload,
  limitUpload,
  requireTrustedWriteOrigin,
} from "../../http/shared.js";
import { savedRepliesSheet } from "../messaging/saved-replies.js";

const copyUpload = largeUpload({ fileSize: RESTORE_UPLOAD_BYTES, files: 1 });

/** The owner of the store and nobody else — the copy is his, and restore writes his catalog. */
async function requireOwner(request: Request) {
  const { store, actor } = await requireStoreActor(request, "settings.manage");
  if (!isOwnerInPerson(actor))
    throw new HttpError(403, "STAFF_PERMISSION_DENIED", "النسخة الكاملة لصاحب المتجر وحده.");
  return store;
}

export function registerStoreExportRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/export/full.zip",
    asyncRoute(async (request, response) => {
      const store = await requireOwner(request);
      await assertCapabilityAvailable("data.csv", store);
      await limitUpload("store_full_export", store.id);
      await withWorkFile(async (path) => {
        await copyTurn(() => fullStoreExport(store.id, path, [savedRepliesSheet]));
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
      if (!copy?.size)
        throw new HttpError(422, "RESTORE_FILE_REQUIRED", "أرفق ملف النسخة (ZIP) في الحقل «file».");
      const dryRun = request.query.dryRun === "true";
      const result = await copyTurn(() => restoreStoreCopy(store, copy.path, dryRun));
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
