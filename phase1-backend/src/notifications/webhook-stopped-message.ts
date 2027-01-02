/** ق-568 — the mail of a store's webhook address that was stopped: which one, why, and his step. */
import { mailLayout } from "./mail-layout.js";

type Payload = { storeName: string; storeSlug: string; host: string; lastStatus: number | null };

export function webhookStoppedMessage(payload: Record<string, unknown>) {
  const { storeName, storeSlug, host, lastStatus } = payload as Payload;
  const answer = lastStatus ? `آخر جواب منه كان ${lastStatus}.` : "ولم يصلنا منه جواب.";
  return {
    subject: `توقف إرسال إشعارات متجرك «${storeName}» إلى نظامك`,
    ...mailLayout([
      {
        kind: "line",
        text: `أوقفنا إرسال إشعارات متجرك «${storeName}» إلى العنوان ${host}.`,
        strong: host,
      },
      {
        kind: "line",
        text: `ثلاث رسائل متتالية لم تصل إليه، مع أننا أعدنا كل واحدة منها ثماني مرات في أكثر من يومين. ${answer}`,
      },
      {
        kind: "line",
        text: "أخبر مبرمجك. وبعد أن يصلحه، افتح «روابط الإشعار» واضغط «شغّله من جديد».",
      },
      {
        kind: "button",
        label: "افتح روابط الإشعار",
        path: `/merchant/stores/${storeSlug}/dashboard/settings/webhooks`,
      },
      { kind: "foot", text: "طلبات متجرك لم تتأثر، وكلها في لوحتك." },
    ]),
  };
}
