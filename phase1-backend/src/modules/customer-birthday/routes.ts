/**
 * Decision ق-316 — `GET|PUT /store/:storeSlug/account/birthday`: the signed-in customer's own
 * birthday in this store. The merchant reads it through his customer directory.
 */
import type { Express } from "express";
import {
  asyncRoute,
  requireStorefrontCustomer,
  requireTrustedWriteOrigin,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { birthdaySchema } from "./schema.js";
import { customerBirthday, setCustomerBirthday } from "./service.js";

export function registerCustomerBirthdayRoutes(app: Express) {
  app.get(
    "/store/:storeSlug/account/birthday",
    asyncRoute(async (request, response) => {
      const { store, customer } = await requireStorefrontCustomer(request);
      response.status(200).json(await customerBirthday(store.id, customer.id));
    })
  );
  app.put(
    "/store/:storeSlug/account/birthday",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, customer } = await requireStorefrontCustomer(request);
      const { birthDate } = parseOrThrow(birthdaySchema, request.body ?? {});
      response.status(200).json(await setCustomerBirthday(store.id, customer.id, birthDate));
    })
  );
}
