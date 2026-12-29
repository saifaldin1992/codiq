/**
 * ق-417 — the mails about an account's own protection: the two links of a change of address, and
 * the news of its second factor. Each says what happened, and what to do if it was not him.
 * ق-510: what was decided on his registration.
 * ق-434, ق-477, ق-558, ق-564: and what waits for the owner himself — documents to decide, a store
 * that wrote, a merchant past ordinary use, a market ready to open.
 */
import { openSecret } from "../auth/secret-box.js";
import { ACCOUNT_NOTICE_EVENT, type SecondFactorNotice } from "../services/account-notice.js";
import { REGISTRATION_EVENTS } from "../services/registration-mail.js";
import { baghdadDay } from "../services/store-traffic.service.js";
import { planTitle } from "../../../shared/plans/plan-name.js";
import { publicUrl } from "./messaging-compliance.service.js";
import { newDeviceMessage } from "./new-device-message.js";
import { LOCALE } from "../../../shared/text/locale.js";

export const ACCOUNT_EVENTS: readonly string[] = [
  ACCOUNT_NOTICE_EVENT,
  "account.email_change",
  "identity.waiting",
  "platform_message.received",
  "platform.natural_use_passed",
  "platform.market_ready",
  ...REGISTRATION_EVENTS,
];

const NOTICES: Record<SecondFactorNotice, { subject: string; body: string }> = {
  second_factor_stopped: {
    subject: "أوقفنا محاولة دخول إلى حسابك في كودك",
    body:
      "كتب أحدهم كلمة مرورك الصحيحة، ثم عشرة رموز تحقق غير صحيحة، فأوقفنا إدخال الرمز ساعة." +
      "\n\nإن كنت أنت، فانتظر ساعة ثم حاول من جديد." +
      "\nإن لم تكن أنت، فكلمة مرورك معروفة لغيرك: غيّرها الآن من «نسيت كلمة المرور» في صفحة الدخول.",
  },
  second_factor_on: {
    subject: "شُغّل التحقق بخطوتين على حسابك في كودك",
    body:
      "من الآن يطلب الدخول رمزاً من تطبيق المصادقة بعد كلمة المرور." +
      "\n\nإن لم تفعل هذا بنفسك، فغيّر كلمة مرورك الآن وراسلنا.",
  },
  second_factor_off: {
    subject: "أُوقف التحقق بخطوتين على حسابك في كودك",
    body:
      "من الآن يكفي الدخول بكلمة المرور وحدها." +
      "\n\nإن لم تفعل هذا بنفسك، فغيّر كلمة مرورك الآن ثم شغّل التحقق من جديد.",
  },
};

function identityWaiting(payload: Record<string, unknown>) {
  const day = (value: unknown) => baghdadDay(new Date(String(value)));
  const link = publicUrl(String(payload.path ?? ""));
  return {
    subject: "وثائق متاجر تنتظر قرارك في كودك",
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
  const plan = payload.planName ? ` (${planTitle(String(payload.planName))})` : "";
  return {
    subject: `رسالة من متجر ${store} إلى كودك`,
    body:
      `كتب متجر ${store}${plan} رسالة إلى المنصة وتنتظر ردّك.` +
      (link ? `\n\nاقرأها وردّ عليها من هنا: ${link}` : ""),
  };
}

const count = new Intl.NumberFormat(LOCALE);

function marketReady(payload: Record<string, unknown>) {
  const link = publicUrl(String(payload.path ?? ""));
  return {
    subject: "السوق جاهز للفتح في كودك",
    body:
      `صار في السوق ${count.format(Number(payload.stores ?? 0))} متاجر موثّقة.` +
      " السوق ما زال مخفياً عن الزبائن، ولا يُفتح إلا بضغطة منك." +
      (link ? `\n\nافتحه من هنا: ${link}` : ""),
  };
}

function naturalUsePassed(payload: Record<string, unknown>) {
  const link = publicUrl(String(payload.path ?? ""));
  const merchant = String(payload.merchant ?? "");
  const plan = planTitle(String(payload.planName ?? ""));
  const used = count.format(Number(payload.used ?? 0));
  return {
    subject: `${merchant}: ${used} طلب في هذا الشهر`,
    body:
      `وصلت طلبات «${merchant}» إلى ${used} في هذا الشهر على ${plan}،` +
      " وهي بلا حد للاستعمال الطبيعي." +
      "\n\nلا يتوقف شيء عند التاجر ولا تصله رسالة. إن أردت، فاتفق معه على الباقة المخصصة." +
      (link ? `\n\nافتح قائمة التجار من هنا: ${link}` : ""),
  };
}

function registrationDecided(eventType: string, payload: Record<string, unknown>) {
  const name = String(payload.name ?? "");
  const link = publicUrl("/merchant/login");
  if (eventType === "account.registration_refused")
    return {
      subject: "لم يُقبل طلب متجرك في كودك",
      body:
        `راجعنا طلب «${name}» ولم نقبله.` +
        `\n\nالسبب: ${String(payload.reason ?? "")}` +
        "\n\nإن تغيّر ما ذكرناه فراسلنا، ونعيد النظر في الطلب.",
    };
  return {
    subject: "قُبل طلبك: متجرك مفتوح في كودك",
    body:
      `راجعنا طلب «${name}» وقبلناه، ومتجرك مفتوح الآن.` +
      (link ? `\n\nادخل إلى لوحتك من هنا: ${link}` : ""),
  };
}

export function accountMessage(eventType: string, payload: Record<string, unknown>) {
  if (eventType === ACCOUNT_NOTICE_EVENT)
    return NOTICES[payload.notice as SecondFactorNotice] ?? newDeviceMessage(payload);
  if (eventType === "identity.waiting") return identityWaiting(payload);
  if (eventType === "platform_message.received") return storeWrote(payload);
  if (eventType === "platform.natural_use_passed") return naturalUsePassed(payload);
  if (eventType === "platform.market_ready") return marketReady(payload);
  if (REGISTRATION_EVENTS.includes(eventType)) return registrationDecided(eventType, payload);
  const link = openSecret("email-change-link", String(payload.linkSealed ?? ""));
  const newEmail = String(payload.newEmail ?? "");
  const valid = `\n\nالرابط صالح ${String(payload.hours ?? 24)} ساعة.`;
  if (payload.side === "current")
    return {
      subject: "أكّد تغيير بريد دخولك إلى كودك",
      body:
        `طُلب تغيير بريد حسابك من هذا البريد إلى ${newEmail}.` +
        "\n\nإن كنت أنت، فأكّد من هنا، وأكّد أيضاً من الرسالة التي وصلت إلى البريد الجديد:" +
        `\n${link}` +
        valid +
        "\n\nإن لم تطلب هذا، فلا تفتح الرابط: لن يتغيّر بريدك." +
        " وغيّر كلمة مرورك، فقد يكون أحدهم داخل حسابك.",
    };
  return {
    subject: "أكّد بريدك الجديد في كودك",
    body:
      `طُلب أن يصير هذا البريد بريد الدخول إلى حساب في كودك.` +
      `\n\nإن كنت أنت، فأكّد من هنا، وأكّد أيضاً من الرسالة التي وصلت إلى بريدك الحالي:\n${link}` +
      valid +
      `\n\nإن لم تطلب هذا، فتجاهل الرسالة — لن يُستعمل بريدك.`,
  };
}
