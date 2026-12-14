/**
 * Ideas study ح-6 — the store's full copy, one download. The OWNER only: the file carries every
 * customer's phone and the whole ledger, more than any one staff permission was ever granted, so
 * no combination of permissions stands in for owning the store. Throttled: each download reads
 * the whole store.
 */
import type { Express } from "express";
import { HttpError } from "../../auth/auth.errors.js";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { assertCapabilityAvailable } from "../../services/availability.service.js";
import { fullStoreExport } from "../../services/export/full-export.js";
import { asyncRoute, limitUpload } from "../../http/shared.js";

export function registerStoreExportRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/export/full.zip",
    asyncRoute(async (request, response) => {
      const { store, actor } = await requireStoreActor(request, "settings.manage");
      if (actor.kind !== "merchant")
        throw new HttpError(403, "STAFF_PERMISSION_DENIED", "النسخة الكاملة لصاحب المتجر وحده.");
      await assertCapabilityAvailable("data.csv", store);
      await limitUpload("store_full_export", store.id);
      const zip = await fullStoreExport(store.id);
      const day = new Date().toISOString().slice(0, 10);
      response.setHeader("Content-Type", "application/zip");
      response.setHeader("Cache-Control", "private, no-store");
      response.setHeader(
        "Content-Disposition",
        `attachment; filename="codiq-${store.slug}-${day}.zip"`
      );
      response.status(200).send(zip);
    })
  );
}
