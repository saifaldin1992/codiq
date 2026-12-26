/** ق-523 — closing the till's day, and the merchant's list of closes. */
import type { Express } from "express";
import { requireStoreActor } from "../../../auth/staff-permissions.js";
import { paginationQuerySchema } from "../../../http/schemas/list.schema.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../../http/shared.js";
import { parseOrThrow } from "../../../http/validate.js";
import { assertCapabilityAvailable } from "../../../services/availability.service.js";
import { dayCloses, openDays } from "../day-report.js";
import { closeDay, openDay } from "../days.js";
import { tillDayCloseSchema, tillDayQuerySchema } from "../schema.js";

export function registerTillDayRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/pos/day",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "pos.sell");
      await assertCapabilityAvailable("pos.sell", store);
      const { deviceId } = parseOrThrow(tillDayQuerySchema, { deviceId: request.query.deviceId });
      const day = await openDay(store.id, deviceId);
      response.status(200).json({ storeSlug: store.slug, day });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/pos/day/close",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, actor } = await requireStoreActor(request, "pos.sell");
      await assertCapabilityAvailable("pos.sell", store);
      const wanted = parseOrThrow(tillDayCloseSchema, request.body ?? {});
      const made = await closeDay(store.id, actor, wanted);
      response.status(made.replayed ? 200 : 201).json({ storeSlug: store.slug, ...made });
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/pos/day-closes",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "settings.manage");
      const { limit, cursor } = parseOrThrow(paginationQuerySchema, request.query);
      const list = await dayCloses(store.id, limit, cursor);
      const open = await openDays(store.id);
      response.status(200).json({ storeSlug: store.slug, open, ...list });
    })
  );
}
