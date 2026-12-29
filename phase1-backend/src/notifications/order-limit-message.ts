/**
 * ق-504 — the mail before a merchant's month is full, and the one when it is: how many orders came,
 * what happens at the limit, and the plan that takes more.
 */
import type { MonthNotice } from "../services/entitlement/month-meter.js";
import {
  LIMIT_NEAR_PERCENT,
  type LimitLevel,
  usedPercent,
} from "../../../shared/plans/order-limit.js";
import { isUnlimited } from "../../../shared/plans/limits.js";
import { planTitle } from "../../../shared/plans/plan-name.js";
import { countedNoun } from "../../../shared/text/counted-noun.js";
import { mailLayout, type MailPart } from "./mail-layout.js";
import { LOCALE } from "../../../shared/text/locale.js";

export const ORDER_LIMIT_EVENTS: readonly string[] = [
  "subscription.orders_near",
  "subscription.orders_reached",
];

const digits = new Intl.NumberFormat(LOCALE);
const num = (value: number) => digits.format(value);
const ORDERS = { one: "طلب", two: "طلبين", few: "طلبات", many: "طلباً" };

function orders(count: number) {
  const { number, noun } = countedNoun(count, ORDERS, num);
  return number ? `${number} ${noun}` : noun;
}

const takes = (count: number) => (isUnlimited(count) ? "طلبات بلا حد" : orders(count));

type Payload = Omit<MonthNotice<LimitLevel>, "level"> & { storeName: string | null };

/** One store is named; several are «متاجرك», since the plan counts them together. */
function named(storeName: string | null) {
  if (!storeName)
    return {
      reached: "وصلت متاجرك",
      took: "استقبلت متاجرك",
      stops: "تتوقف متاجرك عن استقبال",
      shut: "متاجرك لا تستقبل طلبات جديدة الآن. تعود وحدها",
    };
  const store = storeName.startsWith("متجر") ? storeName : `متجر ${storeName}`;
  return {
    reached: `وصل ${store}`,
    took: "استقبل متجرك",
    stops: "يتوقف المتجر عن استقبال",
    shut: "متجرك لا يستقبل طلبات جديدة الآن. يعود وحده",
  };
}

export function orderLimitMessage(eventType: string, payload: Record<string, unknown>) {
  const { used, limit, planName, next, storeName } = payload as unknown as Payload;
  const full = eventType === "subscription.orders_reached";
  const say = named(storeName);
  const percent = usedPercent(used, limit);
  const kept = "وطلباتك التي وصلت تبقى كما هي.";
  const came = full ? orders(used) : `${orders(used)} من ${num(limit)}`;
  const parts: MailPart[] = [
    {
      kind: "line",
      text: full
        ? `${say.took} ${came} في هذا الشهر، وحد ${planTitle(planName)} ${num(limit)}.`
        : `${say.took} ${came} في هذا الشهر على ${planTitle(planName)}.`,
      strong: came,
    },
    { kind: "bar", percent, full },
    {
      kind: "line",
      text: full
        ? `${say.shut} أول الشهر القادم${next ? "، أو حال تفعيل باقة أكبر" : ""}. ${kept}`
        : `عند ${orders(limit)} ${say.stops} طلبات جديدة حتى أول الشهر القادم. ${kept}`,
    },
  ];
  if (next)
    parts.push(
      {
        kind: "line",
        text:
          `${planTitle(next.name)} تستقبل ${takes(next.limit)} في الشهر ` +
          `بسعر ${num(next.monthlyPriceIqd)} د.ع.`,
      },
      { kind: "button", label: "ارفع باقتك", path: "/merchant/dashboard/settings/subscription" }
    );
  parts.push({
    kind: "foot",
    text: `تصلك هذه الرسالة مرة عند ${num(LIMIT_NEAR_PERCENT)}٪ ومرة عند الوصول إلى الحد.`,
  });
  return {
    subject: full
      ? `${say.reached} إلى حد طلبات الشهر`
      : `${say.reached} إلى ${num(percent)}٪ من طلبات الشهر`,
    ...mailLayout(parts),
  };
}
