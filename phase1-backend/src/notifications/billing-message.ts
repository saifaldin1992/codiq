/**
 * ق-275 — the merchant's subscription mail. Calm and short: what happened, what his shoppers
 * see, what still works, and the one thing to do. Never alarming — he is late, not in trouble —
 * and never vague about the date, because the date is the whole message.
 */
import { baghdadDay } from "../services/store-traffic.service.js";

export const BILLING_NOTICE_EVENTS = ["subscription.past_due", "subscription.suspended"] as const;

/** The day in Baghdad (ق-347) — the merchant's calendar, not the server's. */
function day(value: unknown): string {
  const date = value ? new Date(String(value)) : null;
  return date && !Number.isNaN(date.valueOf()) ? baghdadDay(date) : "";
}

export function billingMessage(
  eventType: string,
  payload: Record<string, unknown>,
  canReply: boolean
) {
  const contact = canReply
    ? `للتسديد، راسلنا بالرد على هذه الرسالة أو تواصل مع إدارة المنصّة.`
    : `للتسديد، تواصل مع إدارة المنصّة.`;
  if (eventType === "subscription.suspended") {
    return {
      subject: `متجرك متوقّف مؤقتاً — اشتراك Codiq بانتظار الدفع`,
      body:
        `انتهت مهلة دفع اشتراكك في Codiq، ` +
        `فصار متجرك يظهر للزبائن «في صيانة» ولا يستقبل طلبات جديدة.` +
        `\n\nلوحة التحكم تعمل كالمعتاد، وطلباتك ومنتجاتك وزبائنك محفوظة كلّها — لا يُحذف شيء.` +
        `\nحين تُسجَّل الدفعة يعود متجرك كما كان فوراً، دون أيّ خطوة منك.` +
        `\n\n${contact}`,
    };
  }
  const graceEnds = day(payload.graceEndsAt);
  const due = day(payload.paidThrough);
  return {
    subject: `حلّ موعد دفع اشتراكك في Codiq`,
    body:
      `حلّ موعد دفع اشتراكك في Codiq${due ? ` (${due})` : ""}.` +
      `\n\nيبقى متجرك يعمل ويستقبل الطلبات كالمعتاد حتى ${graceEnds}.` +
      `\nإن لم تُسجَّل الدفعة حتى ذلك اليوم، يظهر متجرك للزبائن «في صيانة» إلى أن تُسدَّد، ` +
      `وتبقى لوحة التحكم وبياناتك كما هي.` +
      `\n\n${contact}`,
  };
}
