/**
 * ق-473 — the store writes what the customer said about an order (services/orders/contact-marks).
 * It is read with the order itself; writing it is the order's own permission.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { markContact } from "../../services/orders/contact-marks.js";
import { contactMarkSchema } from "./schema.js";

export function registerOrderContactRoutes(app: Express) {
  app.post(
    "/merchant/stores/:storeSlug/orders/:orderId/contact-marks",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, actor } = await requireStoreActor(request, "orders.update");
      const { mark } = parseOrThrow(contactMarkSchema, request.body ?? {});
      const contact = await markContact(store.id, actor, request.params.orderId, mark);
      response.status(201).json({ storeSlug: store.slug, order: { contact } });
    })
  );
}
