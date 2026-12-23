/**
 * ق-417 — ten wrong codes stop the second step of a sign-in for an hour, and the account's own
 * address is told.
 *
 * Whoever is asked for a code has already given the right password, so the budget belongs to the
 * ACCOUNT, not to the address the request came from. It ends early when the password changes: the
 * one who holds the mailbox takes the account back at once, and the one who knew the old password
 * no longer reaches this step.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { prisma } from "../db/prisma.js";
import { mailAccountNotice } from "./account-notice.js";
import { clearStorefrontRateLimit, countStorefrontAttempt } from "./storefront/rate-limit.js";

const SECOND_FACTOR_LIMIT = 10;
const WINDOW_MS = 60 * 60 * 1000;

const bucket = (kind: string, id: string) => ({ scope: "second_factor", rawKey: `${kind}:${id}` });

/** Runs one check of a code against the account's budget; a right code empties it. */
export async function countedSecondFactor<T extends { ok: boolean }>(
  account: { kind: string; id: string; email: string },
  check: () => Promise<T>
): Promise<T> {
  const key = bucket(account.kind, account.id);
  const attempt = await countStorefrontAttempt({ ...key, windowMs: WINDOW_MS });
  if (attempt > SECOND_FACTOR_LIMIT)
    throw new HttpError(
      429,
      "SECOND_FACTOR_STOPPED",
      "توقّف إدخال الرمز ساعة بعد عشر محاولات غير صحيحة. إن لم تكن أنت، فغيّر كلمة مرورك الآن."
    );
  const result = await check();
  if (result.ok) await clearStorefrontRateLimit(key);
  else if (attempt === SECOND_FACTOR_LIMIT)
    await mailAccountNotice(account.email, "second_factor_stopped");
  return result;
}

/** A new password starts a new budget. */
export const clearSecondFactorAttempts = (
  kind: string,
  id: string,
  db: Prisma.TransactionClient = prisma
) => clearStorefrontRateLimit(bucket(kind, id), db);
