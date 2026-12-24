/**
 * ق-417 — the mails about an account's own protection: the two links of a change of address, and
 * the news of its second factor. Each says what happened, and what to do if it was not him.
 * ق-434, ق-477: and what waits for the owner himself — documents to decide, a store that wrote.
 */
import { openSecret } from "../auth/secret-box.js";
import { ACCOUNT_NOTICE_EVENT, type AccountNotice } from "../services/account-notice.js";
import { baghdadDay } from "../services/store-traffic.service.js";
import { publicUrl } from "./messaging-compliance.service.js";

export const ACCOUNT_EVENTS: readonly string[] = [
  ACCOUNT_NOTICE_EVENT,
  "account.email_change",
  "identity.waiting",
  "platform_message.received",
];

const NOTICES: Record<AccountNotice, { subject: string; body: string }> = {
  second_factor_stopped: {
    subject: "أوقفنا محاولة دخول إلى حسابك في Codiq",
    body:
      "كتب أحدهم كلمة مرورك الصحيحة، ثم عشرة رموز تحقق غير صحيحة، فأوقفنا إدخال الرمز ساعة." +
      "\n\nإن كنت أنت، فانتظر ساعة ثم حاول من جديد." +
      "\nإن لم تكن أنت، فكلمة مرورك معروفة لغيرك: غيّرها الآن من «نسيت كلمة المرور» في صفحة الدخول.",
  },
  second_factor_on: {
    subject: "شُغّل التحقق بخطوتين على حسابك في Codiq",
    body:
      "من الآن يطلب الدخول رمزاً من تطبيق المصادقة بعد كلمة المرور." +
      "\n\nإن لم تفعل هذا بنفسك، فغيّر كلمة مرورك الآن وراسلنا.",
  },
  second_factor_off: {
    subject: "أُوقف التحقق بخطوتين على حسابك في Codiq",
    body:
      "من الآن يكفي الدخول بكلمة المرور وحدها." +
      "\n\nإن لم تفعل هذا بنفسك، فغيّر كلمة مرورك الآن ثم شغّل التحقق من جديد.",
  },
};

function identityWaiting(payload: Record<string, unknown>) {
  const day = (value: unknown) => baghdadDay(new Date(String(value)));
  const link = publicUrl(String(payload.path ?? ""));
  return {
    subject: "وثائق متاجر تنتظر قرارك في Codiq",
    body:
      `عدد المتاجر التي أرسلت وثيقة التوثيق وتنتظر قرارك: ${String(payload.waiting ?? "")}.` +
      ` أقدمها أُرسلت في ${day(payload.sentAt)}.` +
      `\n\nإن لم تُراجَع قبل ${day(payload.closesAt)}، يُغلق طلبها وحده وتُحذف وثيقتها،` +
      " وللتاجر أن يرسلها من جديد." +
      (link ? `\n\nراجعها من هنا: ${link}` : ""),
  };
}

function storeWrote(payload: Record<string, unknown>) {
  const link = publicUrl(String(payload.path ?? ""));
  const store = String(payload.storeName ?? "");
  return {
    subject: `رسالة من متجر ${store} إلى Codiq`,
    body:
      `كتب متجر ${store} رسالة إلى المنصة وتنتظر ردّك.` +
      (link ? `\n\nاقرأها وردّ عليها من هنا: ${link}` : ""),
  };
}

export function accountMessage(eventType: string, payload: Record<string, unknown>) {
  if (eventType === ACCOUNT_NOTICE_EVENT) return NOTICES[payload.notice as AccountNotice];
  if (eventType === "identity.waiting") return identityWaiting(payload);
  if (eventType === "platform_message.received") return storeWrote(payload);
  const link = openSecret("email-change-link", String(payload.linkSealed ?? ""));
  const newEmail = String(payload.newEmail ?? "");
  const valid = `\n\nالرابط صالح ${String(payload.hours ?? 24)} ساعة.`;
  if (payload.side === "current")
    return {
      subject: "أكّد تغيير بريد دخولك إلى Codiq",
      body:
        `طُلب تغيير بريد حسابك من هذا البريد إلى ${newEmail}.` +
        "\n\nإن كنت أنت، فأكّد من هنا، وأكّد أيضاً من الرسالة التي وصلت إلى البريد الجديد:" +
        `\n${link}` +
        valid +
        "\n\nإن لم تطلب هذا، فلا تفتح الرابط: لن يتغيّر بريدك." +
        " وغيّر كلمة مرورك، فقد يكون أحدهم داخل حسابك.",
    };
  return {
    subject: "أكّد بريدك الجديد في Codiq",
    body:
      `طُلب أن يصير هذا البريد بريد الدخول إلى حساب في Codiq.` +
      `\n\nإن كنت أنت، فأكّد من هنا، وأكّد أيضاً من الرسالة التي وصلت إلى بريدك الحالي:\n${link}` +
      valid +
      `\n\nإن لم تطلب هذا، فتجاهل الرسالة — لن يُستعمل بريدك.`,
  };
}
