/**
 * Phase 30 (ق-269, ق-272) — the owner moves a merchant to a plan and records what he paid for it.
 * Registered from `registerPlatformRoutes` at the place these routes always held.
 */
import type { Express } from "express";
import { requirePlatformActor } from "../../auth/platform-permissions.js";
import { assignMerchantSubscription } from "../../services/entitlement.service.js";
import { recordSubscriptionPayment } from "../../services/entitlement/billing.js";
import { parseOrThrow } from "../validate.js";
import {
  assignMerchantSubscriptionSchema,
  recordSubscriptionPaymentSchema,
} from "../schemas/platform.schema.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../shared.js";

export function registerSubscriptionBillingRoutes(app: Express) {
  app.put(
    "/platform/merchants/:merchantId/subscription",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "plans.manage");
      response
        .status(200)
        .json(
          await assignMerchantSubscription(
            request.params.merchantId,
            parseOrThrow(assignMerchantSubscriptionSchema, request.body ?? {}),
            actor
          )
        );
    })
  );
  // Phase 30 (ق-272): the owner records money received; the store held for it comes back.
  app.post(
    "/platform/merchants/:merchantId/subscription/payments",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "plans.manage");
      response
        .status(201)
        .json(
          await recordSubscriptionPayment(
            request.params.merchantId,
            parseOrThrow(recordSubscriptionPaymentSchema, request.body ?? {}),
            actor
          )
        );
    })
  );
}
