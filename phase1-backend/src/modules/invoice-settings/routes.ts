/**
 * Ideas study ج-8 — the invoice customizer. Whoever prints invoices (orders.view) may read the
 * choices; changing them is a store setting (settings.manage).
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { invoiceSettingsSchema } from "../../http/schemas/invoice-settings.schema.js";
import {
  readInvoiceSettings,
  saveInvoiceSettings,
} from "../../services/invoice-settings.service.js";

export function registerInvoiceSettingsRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/settings/invoice",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "orders.view");
      response
        .status(200)
        .json({ storeSlug: store.slug, invoice: await readInvoiceSettings(store.id) });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/settings/invoice",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      const settings = parseOrThrow(invoiceSettingsSchema, request.body ?? {});
      response
        .status(200)
        .json({ storeSlug: store.slug, invoice: await saveInvoiceSettings(store.id, settings) });
    })
  );
}
