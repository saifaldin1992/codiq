/**
 * Ideas study ع-11 — the merchant reads and edits his own profile. The subject is always the
 * caller himself; staff and members are not merchants and never reach these.
 */
import type { Express } from "express";
import {
  asyncRoute,
  requireMerchantSession,
  requireTrustedWriteOrigin,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { updateMerchantProfileSchema } from "../../http/schemas/merchant-profile.schema.js";
import { merchantProfile, updateMerchantProfile } from "./service.js";

export function registerMerchantProfileRoutes(app: Express) {
  app.get(
    "/merchant/profile",
    asyncRoute(async (request, response) => {
      const { subjectId } = await requireMerchantSession(request);
      response.status(200).json({ profile: await merchantProfile(subjectId) });
    })
  );
  app.patch(
    "/merchant/profile",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { subjectId } = await requireMerchantSession(request);
      const input = parseOrThrow(updateMerchantProfileSchema, request.body ?? {});
      response.status(200).json({ profile: await updateMerchantProfile(subjectId, input) });
    })
  );
}
