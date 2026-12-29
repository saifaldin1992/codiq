/**
 * ق-511 — the mail of a move to a smaller plan: what it does not open, the day that stops, and
 * that what he set up stays.
 */
import { planTitle } from "../../../shared/plans/plan-name.js";
import { mailLayout } from "./mail-layout.js";
import { LOCALE } from "../../../shared/text/locale.js";

const day = new Intl.DateTimeFormat(LOCALE, { dateStyle: "long", timeZone: "Asia/Baghdad" });
const together = new Intl.ListFormat("ar", { type: "conjunction" });

type Payload = { planName: string; features: string[]; stopsAt: string };

export function featuresStoppingMessage(payload: Record<string, unknown>) {
  const { planName, features, stopsAt } = payload as unknown as Payload;
  const until = day.format(new Date(stopsAt));
  return {
    subject: `ميزات في متجرك تتوقف يوم ${until}`,
    ...mailLayout([
      { kind: "line", text: `انتقل حسابك إلى ${planTitle(planName)}. هذه الميزات ليست فيها:` },
      { kind: "line", text: `${together.format(features)}.`, strong: together.format(features) },
      { kind: "line", text: `تبقى تعمل كما هي حتى ${until}، ثم تتوقف.`, strong: until },
      {
        kind: "line",
        text: "إعداداتها تبقى محفوظة، وتعود كما كانت حين ترجع إلى باقة تشملها.",
      },
      { kind: "button", label: "قارن الباقات", path: "/merchant/dashboard/settings/subscription" },
      { kind: "foot", text: "ما لم تستعمله من هذه الميزات لا يغيّر شيئاً في متجرك." },
    ]),
  };
}
