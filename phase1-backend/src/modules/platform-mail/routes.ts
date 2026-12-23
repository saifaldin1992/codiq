/**
 * ق-427 — mail that never arrived, for whoever oversees the merchants (the complaints' permission).
 *
 *   GET   /platform/mail/failed              the list, newest first, by page
 *   POST  /platform/mail/failed/:mailId/resend   one again
 *   POST  /platform/mail/failed/resend       every one of the last week again
 */
import type { Express } from "express";
import { requirePlatformActor } from "../../auth/platform-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { failedMail, resendFailedMail, resendRecentFailures } from "./service.js";

export function registerPlatformMailRoutes(app: Express) {
  app.get(
    "/platform/mail/failed",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "merchants.manage");
      response.status(200).json(await failedMail(request.query.limit, request.query.cursor));
    })
  );
  app.post(
    "/platform/mail/failed/resend",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "merchants.manage");
      response.status(202).json(await resendRecentFailures(actor));
    })
  );
  app.post(
    "/platform/mail/failed/:mailId/resend",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "merchants.manage");
      response.status(202).json(await resendFailedMail(actor, request.params.mailId));
    })
  );
}
