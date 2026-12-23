/**
 * Phase 30 (ق-269, ق-272), ق-410 — the owner moves a merchant to a plan and records what he paid
 * for it. Registered from `registerPlatformRoutes` at the place these routes always held.
 */
import type { Express } from "express";
import {
  requirePlatformActor,
  requirePlatformOwnerActor,
} from "../../auth/platform-permissions.js";
import { assignMerchantSubscription } from "../../services/entitlement.service.js";
import { previewPlanChange } from "../../services/entitlement/plan-change.js";
import { correctSubscriptionPayment } from "../../services/entitlement/payment-correction.js";
import { recordSubscriptionPayment } from "../../services/entitlement/subscription-payments.js";
import { parseOrThrow } from "../validate.js";
import {
  assignMerchantSubscriptionSchema,
  correctPaymentSchema,
  planChangePreviewSchema,
  recordSubscriptionPaymentSchema,
} from "../schemas/platform.schema.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../shared.js";

export function registerSubscriptionBillingRoutes(app: Express) {
  app.get(
    "/platform/merchants/:merchantId/subscription/change-preview",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "plans.manage");
      const query = parseOrThrow(planChangePreviewSchema, request.query);
      response.status(200).json({
        preview: await previewPlanChange(request.params.merchantId, {
          planCode: query.planCode,
          paymentReceived: query.paymentReceived === "true",
        }),
      });
    })
  );
  app.put(
    "/platform/merchants/:merchantId/subscription",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "plans.manage");
      const body = parseOrThrow(assignMerchantSubscriptionSchema, request.body ?? {});
      response
        .status(200)
        .json(await assignMerchantSubscription(request.params.merchantId, body, actor));
    })
  );
  // Phase 30 (ق-272): money received; the store held for it comes back.
  app.post(
    "/platform/merchants/:merchantId/subscription/payments",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "plans.manage");
      const body = parseOrThrow(recordSubscriptionPaymentSchema, request.body ?? {});
      response
        .status(201)
        .json(await recordSubscriptionPayment(request.params.merchantId, body, actor));
    })
  );
  // ق-410: the owner's alone — it takes paid days back.
  app.post(
    "/platform/merchants/:merchantId/subscription/payments/:paymentId/correction",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const actor = await requirePlatformOwnerActor(request);
      const { reason } = parseOrThrow(correctPaymentSchema, request.body ?? {});
      const { merchantId, paymentId } = request.params;
      response
        .status(201)
        .json(await correctSubscriptionPayment(actor, merchantId, paymentId, reason));
    })
  );
}
