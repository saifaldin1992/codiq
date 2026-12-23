/**
 * «Your password, please» before something that cannot be undone: the owner's own, asked of an
 * account that is already signed in. Ten tries in ten minutes, and a right one costs nothing.
 */
import { HttpError } from "../auth/auth.errors.js";
import { verifyPassword } from "../auth/identity.js";
import {
  REAUTH_ATTEMPT_LIMIT,
  REAUTH_WINDOW_MS,
  consumeStorefrontRateLimit,
  refundStorefrontRateLimit,
} from "./storefront/rate-limit.js";

export async function proveOwnPassword(
  account: { kind: string; id: string; passwordHash: string },
  password: unknown
): Promise<void> {
  const key = { scope: "password_reverify", rawKey: `${account.kind}:${account.id}` };
  await consumeStorefrontRateLimit({
    ...key,
    limit: REAUTH_ATTEMPT_LIMIT,
    windowMs: REAUTH_WINDOW_MS,
  });
  if (!(await verifyPassword(password, account.passwordHash)))
    throw new HttpError(422, "INVALID_PASSWORD", "كلمة المرور غير صحيحة.");
  await refundStorefrontRateLimit(key);
}
