/**
 * ق-559 — the mail of a move to a plan with less room than he has: what it has room for, what goes
 * out of his shoppers' sight and on which day, what stays unless he arranges otherwise, and that
 * nothing is deleted. The mail of a free month about to end says the same of the free plan.
 */
import { fitWords, type FitCounts, type FitKind } from "../../../shared/plans/fit.js";
import { planTitle } from "../../../shared/plans/plan-name.js";
import { mailLayout } from "./mail-layout.js";
import { LOCALE } from "../../../shared/text/locale.js";

const day = new Intl.DateTimeFormat(LOCALE, {
  ...{ dateStyle: "long", timeZone: "Asia/Baghdad" },
});
const digits = (count: number) => count.toLocaleString(LOCALE);
const together = new Intl.ListFormat("ar", { type: "conjunction" });

const STAYS: Record<FitKind, string> = {
  stores: "أقدم متجر لك",
  categories: "أول الأقسام كما رتّبتها",
  products: "أول المنتجات فيها",
  seats: "أول موظف أضفته",
};

export type Leaving = { room: FitCounts; goes: FitCounts };

/** What goes on the day, and what stays: the kinds that lose something, and no other. */
export function leavingLines({ room, goes }: Leaving, planName: string, until: string) {
  const kinds = (Object.keys(STAYS) as FitKind[]).filter((kind) => goes[kind] > 0);
  const shown = kinds.filter((kind) => kind !== "seats");
  return [
    `في ${planTitle(planName)}: ${fitWords(room, digits)}.`,
    shown.length
      ? `يوم ${until} يختفي عن زبائنك ما زاد عليها: ${fitWords(goes, digits, shown)}.`
      : null,
    goes.seats > 0 ? `يتوقف عن الدخول ${fitWords(goes, digits, ["seats"])} من فريقك.` : null,
    `يبقى ${together.format(kinds.map((kind) => STAYS[kind]))}. رتّب أقسامك وثبّت منتجاتك قبل ذلك اليوم ليبقى ما تريده.`,
    "لا يُحذف شيء، ويعود كله كما كان حين تنتقل إلى باقة تتسع له.",
  ].filter((line): line is string => line !== null);
}

export function planFitMessage(payload: Record<string, unknown>) {
  const { planName, on, ...leaving } = payload as unknown as Leaving & {
    planName: string;
    on: string;
  };
  const until = day.format(new Date(on));
  return {
    subject: `ما يبقى ظاهراً في متجرك بعد يوم ${until}`,
    ...mailLayout([
      { kind: "line", text: `انتقل حسابك إلى ${planTitle(planName)}، وعندك أكثر مما تتسع له.` },
      ...leavingLines(leaving, planName, until).map((text) => ({
        ...{ kind: "line" as const, text },
        ...(text.includes(until) ? { strong: until } : {}),
      })),
      { kind: "button", label: "قارن الباقات", path: "/merchant/dashboard/settings/subscription" },
    ]),
  };
}
