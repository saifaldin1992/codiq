/** ق-522 — returns at the till, for whoever the merchant gave «الإرجاع من الكاشير». */
import type { Express } from "express";
import { requireStoreActor } from "../../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../../http/shared.js";
import { parseOrThrow } from "../../../http/validate.js";
import { assertCapabilityAvailable } from "../../../services/availability.service.js";
import { lastSales, returnsOfOrder, salesOfNumber } from "../return-lookup.js";
import { returnAtTill } from "../returns.js";
import { tillNumberQuerySchema, tillReturnSchema } from "../schema.js";

export function registerTillReturnRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/pos/returns/recent",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "pos.return");
      await assertCapabilityAvailable("pos.sell", store);
      response.status(200).json({ storeSlug: store.slug, sales: await lastSales(store.id) });
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/pos/returns/sale",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "pos.return");
      await assertCapabilityAvailable("pos.sell", store);
      const { number } = parseOrThrow(tillNumberQuerySchema, { number: request.query.number });
      const sales = await salesOfNumber(store.id, number);
      response.status(200).json({ storeSlug: store.slug, sales });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/pos/returns",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, actor } = await requireStoreActor(request, "pos.return");
      await assertCapabilityAvailable("pos.sell", store);
      const wanted = parseOrThrow(tillReturnSchema, request.body ?? {});
      const made = await returnAtTill(store.id, actor, wanted);
      response.status(made.replayed ? 200 : 201).json({ storeSlug: store.slug, ...made });
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/orders/:orderId/till-returns",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "orders.view");
      const returns = await returnsOfOrder(store.id, request.params.orderId);
      response.status(200).json({ storeSlug: store.slug, returns });
    })
  );
}
