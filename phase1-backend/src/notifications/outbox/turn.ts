/**
 * Outbox worker — turn: who carries a mail now, or until when it waits (ق-576).
 *
 * Near the end of the mail company's day the rest of it is kept for what nobody can do without: a
 * password, a sign-in, the account's safety, a subscription, and the codes of a bought card.
 * Everything else goes by the second sender (ق-549), or waits for tomorrow; an offer always waits.
 */
import { restIsKept } from "../daily-quota.js";
import { deferredUntil, nextDayUtc, notificationKind } from "../messaging-compliance.service.js";
import type { NotificationProvider } from "../notification-provider.js";

const NECESSARY = new Set([
  "auth.password_reset",
  "customer.email_code",
  "shopper.email_confirm",
  "account.email_change",
  "account.security_notice",
  "trial.ending",
  "order.digital_delivered",
  "order.codes_owed",
]);
const isNecessary = (event: string) => NECESSARY.has(event) || event.startsWith("subscription.");

type Turn =
  | { by: NotificationProvider | null; waitsUntil?: undefined }
  | { by?: undefined; waitsUntil: Date };

export async function turnOf(
  row: { id: string; eventType: string; channel: string },
  provider: NotificationProvider | null,
  now: Date
): Promise<Turn> {
  if (row.channel !== "email" || !restIsKept(now) || isNecessary(row.eventType))
    return { by: provider };
  // Tomorrow begins with what somebody did; the offers follow over its first hours.
  if ((await notificationKind(row.eventType)) === "marketing")
    return { waitsUntil: deferredUntil(now, row.id) };
  return provider?.second ? { by: provider.second } : { waitsUntil: nextDayUtc(now) };
}
