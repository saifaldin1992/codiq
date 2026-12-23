/**
 * Ideas study ح-1 — the merchant turns his own second factor on and off. The
 * owner's four steps (`/platform/security/totp*`), on the merchant's session:
 * status, the current password for a secret and QR that enable nothing, a working code that
 * switches it on (the ONLY time the recovery codes are readable), and the password again to
 * switch it off. Staff and members are not merchants and never reach these.
 */
import type { Express, Request } from "express";
import {
  asyncRoute,
  requireMerchantSession,
  requireTrustedWriteOrigin,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { totpPasswordSchema, secondFactorSchema } from "../../http/schemas/totp.schema.js";
import {
  beginMerchantTotp,
  confirmMerchantTotp,
  disableMerchantTotp,
  merchantTotpStatus,
} from "../../services/merchant-totp.service.js";

/** The subject is always the caller himself. */
const merchantOf = async (request: Request) => (await requireMerchantSession(request)).subjectId;

export function registerMerchantSecurityRoutes(app: Express) {
  app.get(
    "/merchant/security/totp",
    asyncRoute(async (request, response) => {
      const { subjectId } = await requireMerchantSession(request);
      response.status(200).json({ totp: await merchantTotpStatus(subjectId) });
    })
  );
  app.post(
    "/merchant/security/totp/begin",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const merchantId = await merchantOf(request);
      const { password } = parseOrThrow(totpPasswordSchema, request.body ?? {});
      response.status(200).json(await beginMerchantTotp(merchantId, password));
    })
  );
  app.post(
    "/merchant/security/totp/confirm",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const merchantId = await merchantOf(request);
      const { code } = parseOrThrow(secondFactorSchema, request.body ?? {});
      response.status(200).json(await confirmMerchantTotp(merchantId, code));
    })
  );
  app.post(
    "/merchant/security/totp/disable",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const merchantId = await merchantOf(request);
      const { password } = parseOrThrow(totpPasswordSchema, request.body ?? {});
      await disableMerchantTotp(merchantId, password);
      response.status(204).end();
    })
  );
}
