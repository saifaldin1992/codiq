/** ق-520, ق-521 — the till's screen beside the sale: a scanned code's product, and the receipt. */
import type { Express } from "express";
import { requireStoreActor, requireStoreActorAny } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { assertCapabilityAvailable } from "../../services/availability.service.js";
import { actorName } from "./actor.js";
import { productsOfCode } from "./code.js";
import { saveReceiptSettings, tillSetup } from "./receipt.js";
import { receiptSettingsSchema, tillCodeQuerySchema } from "./schema.js";

const SETUP_READERS = ["pos.sell", "settings.manage"] as const;

export function registerTillRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/pos/scan",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "pos.sell");
      await assertCapabilityAvailable("pos.sell", store);
      const { code } = parseOrThrow(tillCodeQuerySchema, { code: request.query.code });
      const products = await productsOfCode(store.id, code);
      response.status(200).json({ storeSlug: store.slug, products });
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/pos/setup",
    asyncRoute(async (request, response) => {
      const { store, actor, permissions } = await requireStoreActorAny(request, SETUP_READERS);
      await assertCapabilityAvailable("pos.sell", store);
      const mayReturn = permissions.has("pos.return");
      const setup = await tillSetup(store.id, await actorName(actor));
      response.status(200).json({ storeSlug: store.slug, mayReturn, ...setup });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/pos/receipt",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      await assertCapabilityAvailable("pos.sell", store);
      const wanted = parseOrThrow(receiptSettingsSchema, request.body ?? {});
      const receipt = await saveReceiptSettings(store.id, wanted);
      response.status(200).json({ storeSlug: store.slug, receipt });
    })
  );
}
