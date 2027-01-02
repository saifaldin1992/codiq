/**
 * ق-186 (D-90) — the free month is ending: the one message that turns a silent move into a decision
 * the merchant was offered.
 *
 * It names the month's last day, the day he moves and the plan he lands on, and says plainly that
 * nothing is deleted and no shop closes: the fear this message creates («do I lose my shop?») is
 * worse than the fact. ق-128's job guarantees the landing is real.
 */
import { baghdadDay } from "../services/store-traffic.service.js";
import { supportReplyToFromEnv } from "./notification-provider.js";
import { leavingLines, type Leaving } from "./plan-fit-message.js";

const dayOf = (value: unknown) => (value ? baghdadDay(new Date(String(value))) : null);

export function trialEndingMessage(payload: Record<string, unknown>) {
  const days = Number(payload.daysLeft ?? 3);
  const [ends, moves] = [dayOf(payload.endsAt), dayOf(payload.movesAt)]; // Baghdad's days (ق-347)
  const remaining = days === 1 ? "غداً" : days === 2 ? "بعد يومين" : `بعد ${days} أيام`;
  // Absent in a mail queued before the week after the month (ق-558).
  const then = moves
    ? `تبقى ميزات باقتك مفتوحة أسبوعاً بعده، ثم ينتقل حسابك يوم ${moves} إلى الباقة المجانية.`
    : "بعدها ينتقل حسابك تلقائياً إلى الباقة المجانية.";
  const leaving = payload.leaving as (Leaving & { planName: string }) | null | undefined;
  const leaves =
    moves && leaving ? `\n\n${leavingLines(leaving, leaving.planName, moves).join("\n")}` : "";
  return {
    subject: `تجربتك المجانية في كودك تنتهي ${remaining}`,
    body:
      `تنتهي تجربتك المجانية ${remaining}${ends ? ` (${ends})` : ""}.` +
      `\n\n${then} متجرك يبقى مفتوحاً، وطلباتك وزبائنك ومنتجاتك محفوظة، ولا يُحذف شيء.` +
      "\nالذي يتغير هو حدود الباقة وميزاتها." +
      leaves +
      // Said only when ق-184's reply address exists: without it a reply would bounce.
      (supportReplyToFromEnv()
        ? "\n\nإن أردت البقاء على باقتك الحالية، راسلنا بالرد على هذه الرسالة قبل انتهاء المدة."
        : ""),
  };
}
