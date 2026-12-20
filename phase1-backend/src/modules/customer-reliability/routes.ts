/**
 * ق-365 — «موثوقيّة الزبون». The screen reads whether the plan opens it and how many lookups are
 * left today; a lookup is a POST because it is written down and spends the allowance. Both need
 * orders.view — the record is about the people who order — and a lookup needs the top plan.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { HttpError } from "../../auth/auth.errors.js";
import { toE164 } from "../../auth/contact-normalize.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { assertPlanSwitch } from "../../services/entitlement/switches.js";
import { reliabilityLookupSchema } from "./schema.js";
import {
  DAILY_LOOKUPS,
  MIN_RATED,
  reliabilityOpen,
} from "../../services/orders/customer-reliability.js";
import { lookUp } from "./service.js";

export function registerCustomerReliabilityRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/customer-reliability",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "orders.view");
      response.status(200).json({
        storeSlug: store.slug,
        open: await reliabilityOpen(store.merchantId),
        dailyLimit: DAILY_LOOKUPS,
        minRated: MIN_RATED,
      });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/customer-reliability/lookups",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, actor } = await requireStoreActor(request, "orders.view");
      await assertPlanSwitch(store.merchantId, "customer_reliability");
      const input = parseOrThrow(reliabilityLookupSchema, request.body ?? {});
      const phone = toE164(input.phone);
      if (!phone)
        throw new HttpError(
          422,
          "INVALID_PHONE",
          "اكتب الرقم بصيغة 07XXXXXXXXX أو \u200E+9647XXXXXXXXX."
        );
      response.status(200).json(
        await lookUp({
          storeId: store.id,
          actor: { kind: actor.kind, id: actor.id },
          phone,
          source: input.source,
        })
      );
    })
  );
}
