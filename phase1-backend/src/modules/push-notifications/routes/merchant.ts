/**
 * ق-566 — the merchant's own phone: GET|PUT|DELETE /merchant/push/subscription. One yes covers
 * every store of his. The merchant alone: his staff and his team have their own sign-ins.
 */
import type { Express } from "express";
import {
  asyncRoute,
  requireMerchantSession,
  requireTrustedWriteOrigin,
} from "../../../http/shared.js";
import { parseOrThrow } from "../../../http/validate.js";
import { subscribeSchema, unsubscribeSchema } from "../schema.js";
import {
  pushSubscriptionState,
  removePushSubscription,
  savePushSubscription,
} from "../subscriptions.js";

export function registerMerchantPushRoutes(app: Express) {
  app.get(
    "/merchant/push/subscription",
    asyncRoute(async (request, response) => {
      const { subjectId } = await requireMerchantSession(request);
      const { endpoint } = parseOrThrow(unsubscribeSchema, request.query);
      response.status(200).json(await pushSubscriptionState({ merchantId: subjectId }, endpoint));
    })
  );
  app.put(
    "/merchant/push/subscription",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { subjectId } = await requireMerchantSession(request);
      const input = parseOrThrow(subscribeSchema, request.body ?? {});
      const mine = { ...input, marketing: false }; // his orders only: no offers go to him
      response.status(200).json(await savePushSubscription({ merchantId: subjectId }, mine));
    })
  );
  app.delete(
    "/merchant/push/subscription",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { subjectId } = await requireMerchantSession(request);
      const { endpoint } = parseOrThrow(unsubscribeSchema, request.body ?? {});
      response.status(200).json(await removePushSubscription({ merchantId: subjectId }, endpoint));
    })
  );
}
