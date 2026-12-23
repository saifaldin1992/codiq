/**
 * ق-417 — the link a change of sign-in address mails to each of its two mailboxes. No session: the
 * token is the proof, and it travels in the BODY, because a secret in a path lands in logs. What
 * waits, and its cancelling, belong to the account's own session.
 */
import type { Express } from "express";
import { asyncRoute, requirePlatformOwner, requireTrustedWriteOrigin } from "../../http/shared.js";
import { requireShopper } from "../market-account/shopper-auth.js";
import { clientIp } from "../../http/client-ip.js";
import { parseOrThrow } from "../../http/validate.js";
import { consumeStorefrontRateLimit } from "../../services/storefront/rate-limit.js";
import { emailChangeConfirmSchema } from "./schema.js";
import {
  cancelEmailChange,
  confirmEmailChange,
  pendingEmailChange,
} from "../../services/email-change.service.js";

export function registerEmailChangeRoutes(app: Express) {
  app.post(
    "/auth/email-change/confirm",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await consumeStorefrontRateLimit({
        scope: "email_change_confirm",
        rawKey: clientIp(request),
        limit: 300,
        windowMs: 10 * 60 * 1000,
      });
      const { token } = parseOrThrow(emailChangeConfirmSchema, request.body ?? {});
      response.status(200).json(await confirmEmailChange(token));
    })
  );

  app.get(
    "/platform/security/email-change",
    asyncRoute(async (request, response) => {
      const { subjectId } = await requirePlatformOwner(request);
      response.status(200).json({ pending: await pendingEmailChange("platform_owner", subjectId) });
    })
  );
  app.delete(
    "/platform/security/email-change",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { subjectId } = await requirePlatformOwner(request);
      await cancelEmailChange("platform_owner", subjectId);
      response.status(200).json({ pending: null });
    })
  );

  app.get(
    "/market/me/email-change",
    asyncRoute(async (request, response) => {
      const { shopper } = await requireShopper(request);
      response.status(200).json({ pending: await pendingEmailChange("shopper", shopper.id) });
    })
  );
  app.delete(
    "/market/me/email-change",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      await cancelEmailChange("shopper", shopper.id);
      response.status(200).json({ pending: null });
    })
  );
}
