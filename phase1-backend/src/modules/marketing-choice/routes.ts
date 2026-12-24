/** ق-483 — `PUT …/account/preferences/marketing`: the customer's word on the store's offers. */
import type { Express } from "express";
import {
  asyncRoute,
  requireStorefrontCustomer,
  requireTrustedWriteOrigin,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { chooseMarketing } from "../../services/marketing-choice.js";
import { marketingChoiceSchema } from "./schema.js";

export function registerMarketingChoiceRoutes(app: Express) {
  app.put(
    "/store/:storeSlug/account/preferences/marketing",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, customer } = await requireStorefrontCustomer(request);
      const { optIn } = parseOrThrow(marketingChoiceSchema, request.body ?? {});
      const preferences = await chooseMarketing(
        { id: store.id, merchantId: store.merchantId },
        customer.email ?? null,
        optIn
      );
      response.status(200).json({ storeSlug: store.slug, preferences });
    })
  );
}
