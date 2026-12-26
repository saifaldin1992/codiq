/** ق-533 — the stock table and its file, for whoever changes the stock. */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { sendWorkbook } from "../../http/large-uploads.js";
import { asyncRoute } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { stockTableQuerySchema } from "../../http/schemas/stock-table.schema.js";
import { stockTable, writeStockFile } from "./service.js";

export function registerStockTableRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/inventory/table",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "inventory.update");
      const query = parseOrThrow(stockTableQuerySchema, request.query);
      response.status(200).json({ storeSlug: store.slug, ...(await stockTable(store.id, query)) });
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/inventory/table.xlsx",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "inventory.update");
      await sendWorkbook(response, `stock-${store.slug}`, (path) => writeStockFile(store.id, path));
    })
  );
}
