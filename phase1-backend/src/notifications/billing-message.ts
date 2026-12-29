/**
 * ق-275 — the merchant's subscription mail. Calm and short: what happened, what his shoppers
 * see, what still works, and the one thing to do. Never alarming — he is late, not in trouble —
 * and never vague about the date, because the date is the whole message. ق-415: before a renewal on
 * new terms, the price and the limits it begins with.
 */
import { planTitle } from "../../../shared/plans/plan-name.js";
import type { TermsChange } from "../services/entitlement/renewal-notice.js";
import { baghdadDay } from "../services/store-traffic.service.js";
import { LOCALE } from "../../../shared/text/locale.js";

export const BILLING_NOTICE_EVENTS = [
  "subscription.past_due",
  "subscription.suspended",
  "subscription.renewal_terms",
] as const;

/** The day in Baghdad (ق-347) — the merchant's calendar, not the server's. */
function day(value: unknown): string {
  const date = value ? new Date(String(value)) : null;
  return date && !Number.isNaN(date.valueOf()) ? baghdadDay(date) : "";
}

const iqd = (value: unknown) => `${Number(value).toLocaleString(LOCALE)} د.ع`;

const VALUE: Record<TermsChange["unit"], (value: number) => string> = {
  count: (value) => value.toLocaleString(LOCALE),
  bps: (value) => `${value / 100}%`,
  switch: (value) => (value ? "متاح" : "غير متاح"),
};

function renewalTermsMessage(payload: Record<string, unknown>) {
  const from = day(payload.from);
  const changes = (Array.isArray(payload.changes) ? payload.changes : []) as TermsChange[];
  const before = Number(payload.priceBefore);
  const price =
    before === Number(payload.priceAfter)
      ? `يبقى سعر الشهر ${iqd(before)}.`
      : `يصبح سعر الشهر ${iqd(payload.priceAfter)}، وكان ${iqd(before)}.`;
  const rows = changes.map(
    ({ label, unit, from: was, to }) =>
      `\n- ${label}: ${VALUE[unit](to)}، وكان ${VALUE[unit](was)}.`
  );
  return {
    subject: `تجديد اشتراكك في كودك يوم ${from}`,
    body:
      `يتجدّد اشتراكك في ${planTitle(String(payload.planName ?? ""))} يوم ${from}.` +
      `\n\nمن ذلك اليوم ${price}` +
      (rows.length ? `\n\nويتغيّر معه:${rows.join("")}` : "") +
      `\n\nحتى ذلك اليوم يبقى سعرك وحدودك كما هي، وإن دفعت قبله.`,
  };
}

export function billingMessage(
  eventType: string,
  payload: Record<string, unknown>,
  canReply: boolean
) {
  if (eventType === "subscription.renewal_terms") return renewalTermsMessage(payload);
  const contact = canReply
    ? `للتسديد، راسلنا بالرد على هذه الرسالة أو تواصل مع إدارة المنصّة.`
    : `للتسديد، تواصل مع إدارة المنصّة.`;
  if (eventType === "subscription.suspended") {
    return {
      subject: `متجرك متوقّف مؤقتاً — اشتراك كودك بانتظار الدفع`,
      body:
        `انتهت مهلة دفع اشتراكك في كودك، ` +
        `فصار متجرك يظهر للزبائن «في صيانة» ولا يستقبل طلبات جديدة.` +
        `\n\nلوحة التحكم تعمل كالمعتاد، وطلباتك ومنتجاتك وزبائنك محفوظة كلّها — لا يُحذف شيء.` +
        `\nحين تُسجَّل الدفعة يعود متجرك كما كان فوراً، دون أيّ خطوة منك.` +
        `\n\n${contact}`,
    };
  }
  const graceEnds = day(payload.graceEndsAt);
  const due = day(payload.paidThrough);
  // Absent in a mail queued before the price was in it.
  const price = payload.monthlyPriceIqd ? `\nسعر الشهر: ${iqd(payload.monthlyPriceIqd)}.` : "";
  return {
    subject: `حلّ موعد دفع اشتراكك في كودك`,
    body:
      `حلّ موعد دفع اشتراكك في كودك${due ? ` (${due})` : ""}.` +
      price +
      `\n\nيبقى متجرك يعمل ويستقبل الطلبات كالمعتاد حتى ${graceEnds}.` +
      `\nإن لم تُسجَّل الدفعة حتى ذلك اليوم، يظهر متجرك للزبائن «في صيانة» إلى أن تُسدَّد، ` +
      `وتبقى لوحة التحكم وبياناتك كما هي.` +
      `\n\n${contact}`,
  };
}
