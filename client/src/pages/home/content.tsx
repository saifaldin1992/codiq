/**
 * The landing page — content. Split verbatim from Home.tsx (review batch 8, ت-٢);
 * Home.tsx re-exports what it always exported.
 */
import { CreditCard, Smartphone, Wallet } from "lucide-react";
import { merchantMenu } from "@/config/merchant-nav";
import { LOCALE } from "@/lib/locale";
import { t } from "@/i18n";

export type PublicPlan = {
  code: string;
  name: string;
  monthlyPriceIqd: number;
  commissionPercent: number;
  /** The owner's «توصية المنصة» pick — server-enforced to at most one plan. */
  isRecommended: boolean;
  /** The plan `subscribeMerchantToDefaultPlan` really assigns at registration. */
  isDefault: boolean;
  limits: Record<string, number>;
  /** ل-13: the features the plan opens (bundles, custom roles…); absent on an old answer. */
  switches?: Record<string, boolean>;
  /** ق-288: twelve months at the plan's annual rate (some months free). */
  annualPriceIqd: number;
  /** How many of those twelve months the owner gives away. */
  annualMonthsFree: number;
};

export type BillingCycle = "monthly" | "annual";

/** Three real states — «failed» is what the swallowed `.catch()` used to hide. */
export type LoadState = "loading" | "ready" | "failed";

/**
 * ONE numeral system for the whole page. Every figure — prices, plan limits,
 * statistics and commission percentages alike — goes through an `ar-IQ`
 * formatter, so Arabic-Indic digits and the Arabic decimal mark «٫» never sit
 * beside a raw Latin "2.5" inside the same card.
 */
export const money = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

/** Same numeral system as `money`, for the one statistic that can carry a fraction. */
export const decimalMoney = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });

/**
 * Commissions arrive as basis points ÷ 100, so 250bps → 2.5. Formatting them
 * here is what stops «عمولة 2.5%» rendering in Latin digits with a Latin dot
 * two lines above «حتى ٣ متاجر». The sign is the Arabic percent mark «٪».
 */
export const percent = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });

export const PERCENT_SIGN = "٪";

/**
 * Arabic tamyiz — the counted noun changes shape with its number, and printing
 * one bare singular for every count («حتى ٣ متجر») is simply ungrammatical:
 *   1        → singular + واحد            «متجر واحد»
 *   2        → dual, and the numeral drops «متجرين»
 *   3 – 10   → جمع قلة                    «٣ متاجر»
 *   ≥100 round → مضاف إليه مجرور, which is the bare singular «٥٠٠ منتج»
 *   otherwise (11+) → مفرد منصوب          «١١ متجرًا»
 * `number: null` is how 1 and 2 suppress the digit — Arabic carries the count
 * inside the noun itself there, so «حتى ٢ متجرين» would say it twice.
 */
type CountedNoun = { one: string; two: string; few: string; many: string };

export function countedNoun(
  count: number,
  forms: CountedNoun
): { number: string | null; noun: string } {
  if (count === 1) return { number: null, noun: `${forms.one} واحد` };
  if (count === 2) return { number: null, noun: forms.two };
  const digits = money.format(count);
  if (count >= 3 && count <= 10) return { number: digits, noun: forms.few };
  if (count >= 100 && count % 100 === 0) return { number: digits, noun: forms.one };
  return { number: digits, noun: forms.many };
}

/** «شهران مجاناً» / «٣ أشهر مجاناً» — the badge on the «سنوي» toggle (ق-288). */
export function freeMonthsLabel(count: number): string {
  const counted = countedNoun(count, {
    one: t("pricing.month.one"),
    two: t("pricing.month.two"),
    few: t("pricing.month.few"),
    many: t("pricing.month.many"),
  });
  const months = counted.number ? `${counted.number} ${counted.noun}` : counted.noun;
  return t("pricing.freeMonths", { months });
}

/**
 * `max_image_storage_mb` is measured in a unit symbol, not an Arabic counted
 * noun, so all four of its forms are identical on purpose: unit symbols do not
 * inflect («حتى ٣ MB صور»).
 */
export const LIMIT_LABELS: [string, CountedNoun][] = [
  ["max_stores", { one: "متجر", two: "متجرين", few: "متاجر", many: "متجرًا" }],
  ["max_products", { one: "منتج", two: "منتجين", few: "منتجات", many: "منتجًا" }],
  ["max_staff", { one: "موظف", two: "موظفَين", few: "موظفين", many: "موظفًا" }],
  [
    "max_monthly_orders",
    { one: "طلب شهرياً", two: "طلبين شهرياً", few: "طلبات شهرياً", many: "طلبًا شهرياً" },
  ],
  [
    "max_image_storage_mb",
    { one: "ميغابايت صور", two: "ميغابايت صور", few: "ميغابايت صور", many: "ميغابايت صور" },
  ],
];

/** What every store has, in four ruled lines. */
export const PILLARS = [
  {
    title: "متجرك لك وحدك",
    text: "طلباتك وزبائنك ومنتجاتك لا يراها متجر آخر، ولا يدخلها إلا من تسمح له.",
  },
  {
    title: "حساب واضح",
    text: "كل مبلغ له سطر بتاريخه وسببه، لا يُمحى ولا يُعدّل، فتعرف ما لك وما عليك.",
  },
  {
    title: "لا يفوتك طلب",
    text: "يصلك خبر الطلب الجديد والمنتج الذي قاربت كميته على النفاد. وإذا لم يصل الخبر أعدنا إرساله.",
  },
  {
    title: "أدوات تكبر معك",
    text: "ترفع منتجاتك كلها بملف واحد، وترى من أين يأتي زوّارك وأين يتركون السلة، وتقيس إعلاناتك على فيسبوك وتيك توك وكوكل.",
  },
];

/** Four steps, each one a screen that exists today. */
export const STEPS = [
  {
    title: "أنشئ متجرك",
    text: "ست خانات تكتبها من هاتفك، ويصير لك متجر برابطه. بلا بطاقة.",
  },
  {
    title: "أضف منتجاتك",
    text: "صورة واسم وسعر، ومعها القياسات والألوان. أو ارفعها كلها بملف واحد.",
  },
  {
    title: "شارك رابط متجرك",
    text: "حدّد المحافظات وسعر التوصيل لكل واحدة، ثم ضع الرابط في صفحتك وإعلانك.",
  },
  {
    title: "استقبل الطلبات",
    text: "تؤكد الطلب مع زبونك وتجهزه وترسله، وتعرف ما وصلك من نقد التوصيل.",
  },
];

/** Arabic-Indic ghost numerals for the how rail — `dir="ltr"` runs, like every figure. */
export const STEP_NUMERALS = ["٠١", "٠٢", "٠٣", "٠٤"];

export const STOREFRONT_CAPABILITIES = [
  "صفحة المنتجات",
  "قياسات وألوان",
  "سلة تحجز الكمية",
  "الدفع عند الاستلام",
  "حساب للزبون وطلباته السابقة",
  "عناوين محفوظة",
  "توصيل حسب المحافظة",
  "كوبونات خصم",
];

/**
 * Electronic payment is NOT live (phase 25a — no gateway agreement signed), so
 * these are rendered as muted «قريباً» chips, never as available methods, and as
 * neutral typographic chips rather than brand logos we hold no licence for.
 */
export const UPCOMING_PAYMENTS = [
  { name: "كي كارد", icon: CreditCard },
  { name: "زين كاش", icon: Smartphone },
  { name: "المحافظ العراقية", icon: Wallet },
];

/** Two of the pillars, in a line each, beside the numbers. */
export const TRUST_FACTS = [
  "لا يرى متجر بيانات متجر آخر.",
  "كل مبلغ يُسجّل مرة واحدة، ولا يُعدّل ولا يُحذف.",
];

/** The merchant's own menu: only built screens are in it. A section still shut is left out. */
export const liveDashboardMenus = () =>
  merchantMenu.groups
    .filter((group) => group.needs !== "market")
    .flatMap((group) => [group, ...group.entries])
    .map((place) => t(place.word));

/** The three product-story beats. */
export const STORY_BEATS = [
  {
    eyebrow: "٠١ · متجرك",
    title: "رابط جاهز للبيع منذ لحظة التسجيل",
    text: "منتجاتك بصورها وأسعارها وقياساتها وألوانها، وسلة، وطلب بالدفع عند الاستلام. تضع الرابط في صفحتك وإعلانك ويطلب الزبون منه.",
  },
  {
    eyebrow: "٠٢ · الطلب",
    title: "تعرف أين وصل كل طلب",
    text: "يبدأ الطلب «جديداً» وتنقله خطوة خطوة حتى يكتمل. الكمية تنقص من مخزونك وحدها، وزبونك يتابع طلبه من متجرك.",
  },
  {
    eyebrow: "٠٣ · لوحة التحكم",
    title: "فريقك يعمل، وأنت تقرر ما يراه",
    text: "تضيف موظفيك وتختار لكل واحد ما يراه وما يغيّره: الطلبات أو المنتجات أو الأرقام. وما لم تسمح به لا يُفتح له.",
  },
];
