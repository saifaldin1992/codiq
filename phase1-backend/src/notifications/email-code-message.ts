/**
 * ق-519 — a code by email. It waits in the outbox like any message of the store's, sealed: the
 * codes' own table keeps only a hash, and a queued message must not hold what that refuses to.
 */
import { openSecret, sealSecret } from "../auth/secret-box.js";

export const EMAIL_CODE_EVENT = "customer.email_code";
/** After it the code no longer opens anything (services/phone-codes/codes.ts). */
export const EMAIL_CODE_MINUTES = 10;
const SEAL = "email-code";

export const sealedCode = (code: string) => ({ codeSealed: sealSecret(SEAL, code) });

export function emailCodeMessage(storeName: string, payload: Record<string, unknown>) {
  const code = openSecret(SEAL, String(payload.codeSealed ?? ""));
  return {
    subject: `رمزك في ${storeName}`,
    body:
      `رمزك هو ${code}\n\nاكتبه في صفحة ${storeName}. صالح لمدة ١٠ دقائق، ولمرة واحدة.` +
      "\nلا تعطه لأحد. وإن لم تطلبه، فتجاهل الرسالة.",
  };
}
