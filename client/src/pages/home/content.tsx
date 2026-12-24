/**
 * The landing page — content. Split verbatim from Home.tsx (review batch 8, ت-٢);
 * Home.tsx re-exports what it always exported.
 */
import { CreditCard, Smartphone, Wallet } from "lucide-react";
import { merchantMenu } from "@/config/merchant-nav";
import { LOCALE } from "@/lib/locale";
import { t } from "@/i18n";

/**
 * ONE numeral system for the whole page. Every figure — prices, plan limits,
 * statistics and commission percentages alike — goes through an `ar-IQ`
 * formatter, so Arabic-Indic digits and the Arabic decimal mark «٫» never sit
 * beside a raw Latin "2.5" inside the same card.
 */
export const money = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

/** Same numeral system as `money`, for the one statistic that can carry a fraction. */
export const decimalMoney = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });

export const PERCENT_SIGN = "٪";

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
