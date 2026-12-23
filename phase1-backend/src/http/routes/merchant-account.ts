/**
 * ق-408, ق-409 — the account between Codiq and a merchant: his wallet, and every payment between
 * the two. Registered from `registerPlatformRoutes` beside the settlements.
 */
import type { Express } from "express";
import { requireMerchantContext } from "../../auth/merchant-context.js";
import {
  requirePlatformActor,
  requirePlatformOwnerActor,
} from "../../auth/platform-permissions.js";
import {
  correctMerchantPayment,
  merchantPayments,
  recordMerchantPayment,
} from "../../services/finance/merchant-payments.js";
import { accountNow, merchantWallet } from "../../services/merchant-wallet.service.js";
import { paginationQuerySchema } from "../schemas/list.schema.js";
import { correctPaymentSchema, recordMerchantPaymentSchema } from "../schemas/platform.schema.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../shared.js";
import { parseOrThrow } from "../validate.js";

export function registerMerchantAccountRoutes(app: Express) {
  // Phase 32: both reads are the owner's, or his accountant's (merchant.finance.view).
  app.get(
    "/merchant/finance/wallet",
    asyncRoute(async (request, response) => {
      const { merchantId } = await requireMerchantContext(request, "merchant.finance.view");
      response.status(200).json({ wallet: await merchantWallet(merchantId) });
    })
  );
  app.get(
    "/merchant/finance/payments",
    asyncRoute(async (request, response) => {
      const { merchantId } = await requireMerchantContext(request, "merchant.finance.view");
      const { limit, cursor } = parseOrThrow(paginationQuerySchema, request.query);
      response.status(200).json(await merchantPayments(merchantId, limit, cursor));
    })
  );
  app.get(
    "/platform/finance/payments/:merchantId",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "finance.view");
      const { limit, cursor } = parseOrThrow(paginationQuerySchema, request.query);
      const { merchantId } = request.params;
      const list = await merchantPayments(merchantId, limit, cursor);
      // ق-414: what stands between them now, beside the payments that made it.
      response.status(200).json({ ...list, account: accountNow(await merchantWallet(merchantId)) });
    })
  );
  app.post(
    "/platform/finance/payments/:merchantId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "finance.settle");
      const body = parseOrThrow(recordMerchantPaymentSchema, request.body ?? {});
      const { merchantId } = request.params;
      response.status(201).json(await recordMerchantPayment(actor, merchantId, body));
    })
  );
  // Taking a recorded payment back is the owner's alone.
  app.post(
    "/platform/finance/payments/:merchantId/:paymentId/correction",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const actor = await requirePlatformOwnerActor(request);
      const { reason } = parseOrThrow(correctPaymentSchema, request.body ?? {});
      const { merchantId, paymentId } = request.params;
      response.status(201).json(await correctMerchantPayment(actor, merchantId, paymentId, reason));
    })
  );
}
