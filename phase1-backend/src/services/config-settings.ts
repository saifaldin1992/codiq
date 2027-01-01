/** The closed settings registry (ق-251); how its levels combine is `config.service.ts`. */
import type { PlanFeatureCode } from "./entitlement.service.js";

export const CONFIG_LEVELS = ["platform", "plan", "merchant", "store", "customer"] as const;
export type ConfigLevel = (typeof CONFIG_LEVELS)[number];
export type ConfigRule = "cap" | "allow" | "pref";
export type SettingValue = number | boolean;

export interface SettingDefinition {
  code: string;
  label: string;
  description: string;
  type: "integer" | "boolean";
  rule: ConfigRule;
  default: SettingValue;
  /** The levels that may hold an opinion; `platform` always may. */
  levels: readonly ConfigLevel[];
  /** For `cap` settings the plan speaks through this plan feature (entitlement). */
  planFeature?: PlanFeatureCode;
  /** Integer bounds accepted at the platform and merchant levels. */
  min?: number;
  max?: number;
  /** The owner's alone: not among the settings a merchant reads. */
  ownerOnly?: true;
}

export const SETTINGS = [
  {
    code: "stores.max",
    label: "عدد المتاجر",
    description: "كم متجراً يفتح التاجر — الباقة تقول، والمنصّة تستطيع أن تضع سقفاً فوق كلّ الباقات.",
    type: "integer",
    rule: "cap",
    default: 3,
    levels: ["platform", "plan"],
    planFeature: "max_stores",
    min: 0,
    max: 10_000,
  },
  {
    code: "catalog.products_max",
    label: "عدد المنتجات",
    description: "سقف المنتجات في المتجر الواحد.",
    type: "integer",
    rule: "cap",
    default: 500,
    levels: ["platform", "plan"],
    planFeature: "max_products",
    min: 0,
    max: 1_000_000,
  },
  {
    code: "catalog.categories_max",
    label: "عدد التصنيفات",
    description: "سقف التصنيفات في متاجر التاجر كلّها.",
    type: "integer",
    rule: "cap",
    default: 30,
    levels: ["platform", "plan"],
    planFeature: "max_categories",
    min: 0,
    max: 1_000_000,
  },
  {
    code: "team.staff_max",
    label: "عدد الموظّفين",
    description: "سقف حسابات الموظّفين للتاجر.",
    type: "integer",
    rule: "cap",
    default: 5,
    levels: ["platform", "plan"],
    planFeature: "max_staff",
    min: 0,
    max: 10_000,
  },
  {
    code: "orders.monthly_max",
    label: "طلبات الشهر",
    description: "سقف الطلبات المحسوبة في الشهر.",
    type: "integer",
    rule: "cap",
    default: 1_000,
    levels: ["platform", "plan"],
    planFeature: "max_monthly_orders",
    min: 0,
    max: 10_000_000,
  },
  {
    code: "till.sales_monthly_max",
    label: "بيعات الكاشير في الشهر",
    description: "سقف بيعات الكاشير في الشهر، في متاجر التاجر كلّها.",
    type: "integer",
    rule: "cap",
    default: 1_000,
    levels: ["platform", "plan"],
    planFeature: "max_monthly_sales",
    min: 0,
    max: 10_000_000,
  },
  {
    code: "storage.image_mb_max",
    label: "مساحة الصور (ميغابايت)",
    description: "سقف ما يرفعه المتجر من صور.",
    type: "integer",
    rule: "cap",
    default: 500,
    levels: ["platform", "plan"],
    planFeature: "max_image_storage_mb",
    min: 0,
    max: 1_000_000,
  },
  {
    code: "marketing.daily_cap",
    label: "رسائل التسويق في اليوم",
    description:
      "كم رسالةً تسويقيّة يرسل المتجر في اليوم. المنصّة تضع السقف، والتاجر يضيّقه لكلّ متاجره، والمتجر يضيّقه لنفسه.",
    type: "integer",
    rule: "cap",
    default: 200,
    levels: ["platform", "merchant", "store"],
    min: 0,
    max: 100_000,
  },
  {
    code: "checkout.guest_allowed",
    label: "إتمام الطلب دون حساب",
    description:
      "هل يشتري الزبون دون تسجيل؟ إن أغلقتها المنصّة لم يفتحها تاجر، وإن أغلقها التاجر لم يفتحها متجر.",
    type: "boolean",
    rule: "allow",
    default: true,
    levels: ["platform", "merchant", "store"],
  },
  {
    code: "loyalty.enabled",
    label: "نقاط الولاء",
    description: "هل يكسب الزبون نقاطاً؟ تُغلق من أعلى ولا تُفتح من أسفل.",
    type: "boolean",
    rule: "allow",
    default: true,
    levels: ["platform", "merchant", "store"],
  },
  {
    code: "digital.codes_enabled",
    label: "بيع الرموز الرقميّة",
    description:
      "هل تبيع المتاجر رموزاً (بطاقات الألعاب والرصيد)؟ مغلق حتّى تفتحه. ما بيع قبل الإغلاق يُسلَّم.",
    type: "boolean",
    rule: "allow",
    default: false,
    levels: ["platform"],
  },
  {
    code: "identity.review_days",
    label: "مهلة مراجعة وثيقة التوثيق (بالأيام)",
    description:
      "كم يوماً تنتظر وثيقة التاجر قرارك. يصلك تذكير قبل نهايتها بأسبوع، وبعدها يُغلق الطلب وحده وتُحذف الوثيقة، وللتاجر أن يرسلها من جديد.",
    type: "integer",
    rule: "cap",
    default: 30,
    levels: ["platform"],
    min: 3,
    max: 365,
  },
  {
    code: "instalments.minimum_iqd",
    label: "أقل مبلغ للأقساط (دينار)",
    description:
      "ما كان أقل منه لا يُعرض عليه قسط ولا يُدفع بالأقساط في السوق. والأقساط نفسها تبدأ بعد الاتفاق مع شركة التقسيط.",
    type: "integer",
    rule: "pref",
    default: 100_000,
    levels: ["platform"],
    min: 0,
    max: 100_000_000,
    ownerOnly: true,
  },
  {
    code: "marketing.opt_in",
    label: "الرسائل التسويقيّة للزبون",
    description:
      "هل يتلقّى هذا الزبون رسائل المتجر التسويقيّة؟ كلمته الأخيرة له — من «تفضيلاتي» أو رابط إلغاء الاشتراك.",
    type: "boolean",
    rule: "pref",
    default: true,
    levels: ["platform", "customer"],
  },
] as const satisfies readonly SettingDefinition[];
