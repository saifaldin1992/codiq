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

/**
 * The pillars ledger — the old 8-card tools grid compressed to four ruled
 * lines (Linear-style: type and a hairline, no icons, no cards). Every claim
 * here survived word-for-word from the audited FEATURES/TRUST_FACTS copy; the
 * isolation line still describes the mechanisms that actually exist (scoped
 * queries + composite keys + isolation suites), never row-level security.
 */
export const PILLARS = [
  {
    title: "عزل متاجر يفرضه الخادم",
    text: "كل استعلام يُقيَّد برقم متجرك على الخادم، ومفاتيح مركّبة في القاعدة تمنع ربط أي سجل بمتجر آخر — وتغطيه اختبارات عزل قبل كل إصدار.",
  },
  {
    title: "مالية شفافة",
    text: "سجل مالي غير قابل للتلاعب، عمولات معلنة لكل باقة، وقيد العمولة يُكتب في نفس معاملة اكتمال الطلب.",
  },
  {
    title: "إشعارات موثوقة",
    text: "كل طلب وتغيير حالة وانخفاض مخزون يسجَّل في نفس معاملة العملية ثم يُرسل بإعادة محاولات تلقائية.",
  },
  {
    title: "أدوات نمو جاهزة",
    text: "استيراد وتصدير CSV محمي من حقن الصيغ، تقارير قمع وإيراد وسلات متروكة، وبكسلات Meta وTikTok وGA4 لكل متجر.",
  },
];

/** Four honest steps — each one maps to a screen that exists today. */
export const STEPS = [
  {
    title: "أنشئ حسابك ومتجرك",
    text: "استمارة واحدة تُنشئ حسابك التاجر ومتجرك الأول ورابطه الفرعي — بلا بطاقة ائتمان.",
  },
  {
    title: "ارفع منتجاتك",
    text: "أضف المنتجات وخياراتها وتصنيفاتها يدوياً، أو استورد منتجاتك كلّها بملف CSV.",
  },
  {
    title: "شارك رابط متجرك",
    text: "اضبط المحافظات التي تخدمها وسعر التوصيل لكل واحدة، ثم انشر رابط متجرك الجاهز للبيع.",
  },
  {
    title: "استقبل الطلبات وحصّل",
    text: "تابع الطلب عبر حالاته، أرسل الإشعارات، واقرأ مستحقاتك وعمولتك في سجل مالي واضح.",
  },
];

/** Arabic-Indic ghost numerals for the how rail — `dir="ltr"` runs, like every figure. */
export const STEP_NUMERALS = ["٠١", "٠٢", "٠٣", "٠٤"];

export const STOREFRONT_CAPABILITIES = [
  "صفحة المنتجات",
  "قياسات وألوان",
  "سلة بحجز مخزون",
  "إتمام الطلب بالدفع عند الاستلام",
  "حساب زبون وسجل طلباته",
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

/**
 * Verifiable statements — each traced to the file that implements it.
 * The isolation line names the four mechanisms that actually exist
 * (phase5.tenancy.integration.ts proves them end to end: a cross-store slug is
 * refused 403 STORE_BOUNDARY_DENIED and a cross-store id 404 RESOURCE_NOT_FOUND).
 * The ledger line stays as written — `ledger_entries_immutable` and
 * `settlements_immutable` in migration 20260825190000 are real database triggers.
 */
export const TRUST_FACTS = [
  "عزل المتاجر يفرضه الخادم: جلسات منفصلة ومفاتيح مركّبة، وتغطيه اختبارات عزل قبل كل إصدار",
  "سجل مالي إضافي فقط — القاعدة ترفض تعديل القيود أو حذفها",
  "قيد العمولة يُكتب في نفس معاملة اكتمال الطلب",
  "إرجاع الطلب خلال ١٥ يوماً يعكس العمولة تلقائياً",
];

/** The merchant's own menu: only built screens are in it. A section still shut is left out. */
export const liveDashboardMenus = () =>
  merchantMenu.groups
    .filter((group) => group.needs !== "market")
    .flatMap((group) => [group, ...group.entries])
    .map((place) => t(place.word));

/** The three product-story beats — copy carried over verbatim from the audited showcase rows. */
export const STORY_BEATS = [
  {
    eyebrow: "٠١ · واجهة المتجر",
    title: "رابط جاهز للبيع منذ لحظة التسجيل",
    text: "يُنشأ لمتجرك رابط فرعي خاص به فور التسجيل: منتجات بالعربية، صفحة منتج بخياراته، سلة تحجز المخزون، وإتمام طلب دون أي إعداد إضافي.",
  },
  {
    eyebrow: "٠٢ · دورة حياة الطلب",
    title: "من «جديدة» إلى «مكتملة» بانتقالات محكومة",
    text: "الطلب لا يقفز بين الحالات: كل انتقال يتحقق منه الخادم، ويكتب حركته المخزنية وإشعاره وقيده المالي في نفس المعاملة — فلا يبقى نصف عملية معلّقاً.",
  },
  {
    eyebrow: "٠٣ · لوحة التحكم",
    title: "فريقك يعمل، وأنت تقرر ما يراه",
    text: "أضف موظفيك بأدوار جاهزة ثم اسمح أو امنع كل صلاحية على حدة. الخادم يعيد حساب الصلاحيات في كل طلب حساس — إخفاء زر في الواجهة ليس حماية.",
  },
];
