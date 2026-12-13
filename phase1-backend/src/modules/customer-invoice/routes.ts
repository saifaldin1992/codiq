/**
 * Ideas study ج-8 / B-21 — the invoice of an order, for the customer who placed it. The store
 * comes from the path and the customer from their own session; the order is matched by both.
 */
import type { Express } from "express";
import { asyncRoute, requireStorefrontCustomer } from "../../http/shared.js";
import { customerInvoice } from "./service.js";

export function registerCustomerInvoiceRoutes(app: Express) {
  app.get(
    "/store/:storeSlug/account/orders/:orderId/invoice",
    asyncRoute(async (request, response) => {
      const { store, customer } = await requireStorefrontCustomer(request);
      response.status(200).json({
        storeSlug: store.slug,
        ...(await customerInvoice(store.id, customer.id, request.params.orderId)),
      });
    })
  );
}
