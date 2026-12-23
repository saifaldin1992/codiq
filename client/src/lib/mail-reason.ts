import { arMail, arMailReasons } from "@/i18n/ar-mail";

/**
 * ق-165 — the WHY behind a message's status. The worker writes `key` or `key:value`; a sent one
 * returns null, because the badge already says it. What is still being tried says so (ق-427).
 */
export function mailReason(outcome: string | null, status: string): string | null {
  if (!outcome) return null;
  const separator = outcome.indexOf(":");
  const key = separator === -1 ? outcome : outcome.slice(0, separator);
  const value = separator === -1 ? "" : outcome.slice(separator + 1);
  const reason = Object.hasOwn(arMailReasons, key) ? arMailReasons[key] : "";
  if (!reason) return null;
  const said = reason.replace("{value}", value);
  const waitsForTomorrow = key.endsWith("_deferred");
  return status === "retry_scheduled" && !waitsForTomorrow ? `${said} ${arMail.willRetry}` : said;
}
