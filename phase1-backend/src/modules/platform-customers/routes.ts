/**
 * و-2 / و-3 (ق-366) — the platform's customers, keyed by phone, for the OWNER in person: the
 * phones of every store's customers are the most sensitive list the platform holds, so no staff
 * role reaches it.
 *
 *   owner  GET /platform/customers?q=&cursor= — one row per phone, newest first
 *   owner  GET /platform/customers/export.csv?q= — the same, as a file
 *   owner  GET /platform/customers/:internalId — one internal number in full
 */
import type { Express } from "express";
import { asyncRoute, requirePlatformOwner } from "../../http/shared.js";
import { sendRows } from "../../http/large-uploads.js";
import { parseOrThrow } from "../../http/validate.js";
import {
  customerDirectorySchema,
  customerExportSchema,
  internalCustomerParamsSchema,
} from "./schema.js";
import {
  customerDirectory,
  internalCustomerDetail,
  exportCustomerDirectory,
} from "./service.js";

export function registerPlatformCustomersRoutes(app: Express) {
  app.get(
    "/platform/customers",
    asyncRoute(async (request, response) => {
      await requirePlatformOwner(request);
      const { q, cursor } = parseOrThrow(customerDirectorySchema, request.query);
      response.status(200).json(await customerDirectory(q, cursor));
    })
  );
  app.get(
    "/platform/customers/export.csv",
    asyncRoute(async (request, response) => {
      await requirePlatformOwner(request);
      const { q } = parseOrThrow(customerExportSchema, request.query);
      const begin = () => {
        response.setHeader("Content-Type", "text/csv; charset=utf-8");
        response.setHeader("Content-Disposition", 'attachment; filename="codiq-customers.csv"');
        response.setHeader("Cache-Control", "no-store");
      };
      await sendRows(response, (write) => exportCustomerDirectory(q, begin, write));
    })
  );
  app.get(
    "/platform/customers/:internalId",
    asyncRoute(async (request, response) => {
      await requirePlatformOwner(request);
      const { internalId } = parseOrThrow(internalCustomerParamsSchema, request.params);
      response.status(200).json(await internalCustomerDetail(internalId));
    })
  );
}
