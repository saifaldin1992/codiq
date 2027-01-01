/**
 * ق-560 — the mail with twenty sales left at the till, and with five: how many were made, what
 * happens at the last one, and the plan whose till has no limit.
 */
import type { MonthNotice } from "../services/entitlement/month-meter.js";
import { usedPercent } from "../../../shared/plans/order-limit.js";
import { isUnlimited } from "../../../shared/plans/limits.js";
import { planTitle } from "../../../shared/plans/plan-name.js";
import { SALES_LEFT, type TillLevel } from "../../../shared/plans/till-month.js";
import { countedNoun } from "../../../shared/text/counted-noun.js";
import { mailLayout, type MailPart } from "./mail-layout.js";
import { LOCALE } from "../../../shared/text/locale.js";

export const TILL_MONTH_EVENTS: readonly string[] = [
  "subscription.sales_near",
  "subscription.sales_last",
];

const num = (value: number) => value.toLocaleString(LOCALE);
const SALES = { one: "بيعة", two: "بيعتان", few: "بيعات", many: "بيعة" };

function sales(count: number) {
  const { number, noun } = countedNoun(count, SALES, num);
  return number ? `${number} ${noun}` : noun;
}

export function tillMonthMessage(payload: Record<string, unknown>) {
  const { used, limit, planName, next } = payload as unknown as MonthNotice<TillLevel>;
  const made = `${sales(used)} من ${num(limit)}`;
  const [near, last] = [SALES_LEFT.near, SALES_LEFT.last].map(sales);
  const parts: MailPart[] = [
    {
      kind: "line",
      text: `سجّل الكاشير ${made} في هذا الشهر على ${planTitle(planName)}.`,
      strong: made,
    },
    { kind: "bar", percent: usedPercent(used, limit), full: false },
    {
      kind: "line",
      text:
        `عند ${sales(limit)} يكمل الكاشير البيع حتى نهاية اليوم نفسه، ثم يتوقف البيع الجديد ` +
        "حتى أول الشهر القادم. الإرجاع وإغلاق اليوم يعملان بعدها كما هما.",
    },
  ];
  if (next) {
    const till = isUnlimited(next.limit) ? "كاشير بلا حد" : sales(next.limit);
    const price = `${num(next.monthlyPriceIqd)} د.ع`;
    parts.push(
      { kind: "line", text: `${planTitle(next.name)}: ${till} في الشهر، بسعر ${price}.` },
      { kind: "button", label: "ارفع باقتك", path: "/merchant/dashboard/settings/subscription" }
    );
  }
  parts.push({
    kind: "foot",
    text: `تصلك هذه الرسالة حين تبقى ${near}، ثم حين تبقى ${last}.`,
  });
  return {
    subject: `بقيت للكاشير ${sales(limit - used)} في هذا الشهر`,
    ...mailLayout(parts),
  };
}
