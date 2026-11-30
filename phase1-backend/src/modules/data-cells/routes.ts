/**
 * GET /platform/data-cells — the environments store data lives in, with their store counts.
 * (One store's environment rides on the owner's store list, GET /platform/stores.)
 *
 * `services.manage`: they describe the platform's technical shape, the audience of «الخدمات
 * والإتاحة» and «الوحدات». Read-only (ADR-007): nothing here moves a store.
 */
import type { Express } from "express";
import { asyncRoute } from "../../http/shared.js";
import { requirePlatformActor } from "../../auth/platform-permissions.js";
import { listDataCells } from "./service.js";

export function registerDataCellsRoutes(app: Express) {
  app.get(
    "/platform/data-cells",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "services.manage");
      response.status(200).json(await listDataCells());
    })
  );
}
