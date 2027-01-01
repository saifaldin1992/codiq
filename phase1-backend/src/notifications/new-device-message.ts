/** ق-527 — the news of a sign-in from a device the account was never seen on. */
import { publicUrl } from "./messaging-compliance.service.js";
import { LOCALE } from "../../../shared/text/locale.js";

const when = (at: unknown) =>
  new Date(String(at)).toLocaleString(LOCALE, {
    timeZone: "Asia/Baghdad",
    dateStyle: "full",
    timeStyle: "short",
  });

export function newDeviceMessage(payload: Record<string, unknown>) {
  const seen = `الجهاز: ${String(payload.device ?? "")}\nالوقت: ${when(payload.at)} (بغداد)`;
  const known = "\n\nنرسل هذه الرسالة مرّة لكلّ متصفّح جديد، أو بعد مسح بياناته.";
  if (payload.notice === "team_new_device") {
    const member = String(payload.member ?? "");
    return {
      subject: `دخل ${member} إلى لوحة المنصة من جهاز جديد`,
      body:
        `دخل حساب ${member} (${String(payload.memberEmail ?? "")}) من فريقك` +
        " من جهاز لم نره عليه من قبل." +
        `\n\n${seen}` +
        "\n\nإن لم تكن متأكداً أنه هو، فاسأله." +
        " وإن لم يكن هو، فأوقف حسابه الآن من صفحة فريق المنصة:" +
        " يخرج من كلّ الأجهزة فوراً." +
        known,
    };
  }
  const link = publicUrl("/platform/dashboard");
  return {
    subject: "دخول إلى حسابك في كودك من جهاز جديد",
    body:
      `دخل أحدهم إلى حسابك في لوحة المنصة من جهاز لم نره عليه من قبل.\n\n${seen}` +
      "\n\nإن كنت أنت، فلا شيء عليك." +
      "\nإن لم تكن أنت، فغيّر كلمة مرورك الآن من لوحتك، فتخرج الأجهزة الأخرى كلّها." +
      (link ? `\n${link}` : "") +
      known,
  };
}
