/**
 * Phase 22 — the Arabic catalog, the platform's base language. Every word a screen shows is
 * meant to live here, keyed by where it is used; English and Sorani fill a copy of this table
 * in P27-9 (ق-95). Screens move onto it as they are touched; pnpm i18n:guard counts the Arabic
 * still written inside the code and lets that number fall, never rise.
 */
import { arCosts } from "./ar-costs";
import { arProductInsights } from "./ar-product-insights";
import { arTeamPresence } from "./ar-team-presence";
import { arCustomerPurchases } from "./ar-customer-purchases";
import { arPreorder } from "./ar-preorder";
import { arDigital } from "./ar-digital";
import { arBirthday } from "./ar-birthday";
import { arReturns } from "./ar-returns";
import { arPrescription } from "./ar-prescription";
import { arActivity } from "./ar-activity";
import { arReelFilters } from "./ar-reel-filters";
import { arCoupons } from "./ar-coupons";
import { arCustomers } from "./ar-customers";
import { arHome } from "./ar-home";
import { arInvoice } from "./ar-invoice";
import { arVariants } from "./ar-variants";
import { arCrash } from "./ar-crash";
import { arFieldNames } from "./ar-field-names";
import { arTeam } from "./ar-team";
import { arBrands } from "./ar-brands";
import { arStorefront } from "./ar-storefront";
import { arSale } from "./ar-sale";
import { arDescription } from "./ar-description";
import { arOrders } from "./ar-orders";
import { arShell } from "./ar-shell";
import { arEmpty } from "./ar-empty";
import { arLoading } from "./ar-loading";
import { arPicker } from "./ar-picker";
import { arCampaign } from "./ar-campaign";
import { arList } from "./ar-list";
import { arCatalogList } from "./ar-catalog-list";
import { arCouriers } from "./ar-couriers";
import { arOnboarding } from "./ar-onboarding";
import { arStoreHelp } from "./ar-store-help";
import { arSignupSurvey } from "./ar-signup-survey";
import { arMerchantProfile } from "./ar-merchant-profile";
import { arManualOrder } from "./ar-manual-order";
import { arLanding } from "./ar-landing";
import { arBundles } from "./ar-bundles";
import { arIdentity } from "./ar-identity";
import { arPlatformBrands } from "./ar-platform-brands";
import { arPlanGate } from "./ar-plan-gate";
import { arReliability } from "./ar-reliability";
import { arPlatformCustomers } from "./ar-platform-customers";
import { arOwnerNav } from "./ar-owner-nav";
import { arHomePayments } from "./ar-home-payments";
import { arCancelOrder } from "./ar-cancel-order";
import { arCustomerAuth } from "./ar-customer-auth";
import { arManualForms } from "./ar-manual-forms";
import { arNotFound } from "./ar-not-found";
import { arTestimonials } from "./ar-testimonials";
import { arVitals } from "./ar-vitals";
import { arPush } from "./ar-push";
import { arApiKeys, arSecretOnce } from "./ar-api-keys";
import { arWebhooks } from "./ar-webhooks";
import { arDomains } from "./ar-domains";
import { arStatus } from "./ar-status";
import { arSettingsNav } from "./ar-settings-nav";
import { arPushBroadcast } from "./ar-push-broadcast";
import { arMarketMap } from "./ar-market-map";
import { arMarketingNav } from "./ar-marketing-nav";

export const ar = {
  ...arCoupons,
  ...arCosts,
  ...arProductInsights,
  ...arTeamPresence,
  ...arCustomerPurchases,
  ...arPreorder,
  ...arDigital,
  ...arBirthday,
  ...arReturns,
  ...arPrescription,
  ...arActivity,
  ...arReelFilters,
  ...arHome,
  ...arOrders,
  ...arCustomers,
  ...arShell,
  ...arEmpty,
  ...arLoading,
  ...arPicker,
  ...arCampaign,
  ...arList,
  ...arCatalogList,
  ...arCouriers,
  ...arOnboarding,
  ...arStoreHelp,
  ...arSignupSurvey,
  ...arMerchantProfile,
  ...arInvoice,
  ...arVariants,
  ...arCrash,
  ...arFieldNames,
  ...arTeam,
  ...arBrands,
  ...arStorefront,
  ...arSale,
  ...arDescription,
  ...arManualOrder,
  ...arLanding,
  ...arBundles,
  ...arIdentity,
  ...arPlatformBrands,
  ...arPlanGate,
  ...arReliability,
  ...arPlatformCustomers,
  ...arOwnerNav,
  ...arHomePayments,
  ...arCancelOrder,
  ...arCustomerAuth,
  ...arManualForms,
  ...arNotFound,
  ...arTestimonials,
  ...arVitals,
  ...arPush,
  ...arApiKeys,
  ...arSecretOnce,
  ...arWebhooks,
  ...arDomains,
  ...arStatus,
  ...arSettingsNav,
  ...arPushBroadcast,
  ...arMarketMap,
  ...arMarketingNav,
  "common.loading": "جارٍ التحميل…",
  "common.confirm": "تأكيد",
  "common.cancel": "إلغاء",
  "common.delete": "حذف",
  "menu.open": "فتح القائمة",
  "menu.close": "إغلاق القائمة",
  "menu.label": "القائمة",
  "copy.link": "نُسخ الرابط.",
  "theme.light": "نهاري",
  "theme.dark": "ليلي",
  "theme.system": "حسب الجهاز",
  "theme.toggle": "المظهر: {current} — اضغط للتبديل",
  "storefront.saved": "تم الحفظ — يظهر في متجرك الآن.",
  "storefront.saveFailed": "تعذر الحفظ.",
  "storefront.guestCheckout.title": "خيارات الشراء",
  "storefront.guestCheckout.hint":
    "هل يشتري الزبون من دون حساب؟ مفعّل افتراضياً: الزبون يكتب اسمه وهاتفه وعنوانه، ويمكنه لاحقاً اختيار كلمة مرور لحفظ طلباته.",
  "storefront.guestCheckout.switch": "السماح بالشراء كضيف",
  "storefront.guestCheckout.on": "الشراء كضيف مفعّل",
  "storefront.guestCheckout.off": "الطلب يتطلب تسجيل الدخول",
  "storefront.guestCheckout.savedOn": "الشراء كضيف مفعّل.",
  "storefront.guestCheckout.savedOff": "صار الطلب يتطلب حساباً.",
  "storefront.search.title": "الظهور في محركات البحث",
  "storefront.search.hint":
    "إن أطفأته يبقى متجرك يعمل لمن معه الرابط، لكنه لا يظهر في نتائج Google. المتجر الجديد مخفيّ حتى تفعّله.",
  "storefront.search.switch": "إظهار متجري في نتائج البحث (Google)",
  "storefront.search.on": "متجري يظهر في نتائج البحث (Google)",
  "storefront.search.off": "متجري مخفيّ عن نتائج البحث",
  "storefront.search.savedOn": "سيظهر متجرك في نتائج البحث بعد أن تزوره محركات البحث.",
  "storefront.search.savedOff": "لن يظهر متجرك في نتائج البحث.",
  "marketCommission.title": "عمولة السوق",
  "marketCommission.hint":
    "تُقتطع من طلبات السوق وحدها. طلبات متجر التاجر نفسه بلا عمولة (ق-300). التغيير يسري على الطلبات التي تكتمل بعده.",
  "marketCommission.label": "النسبة من قيمة المنتجات (%)",
  "marketCommission.save": "حفظ",
  "marketCommission.saved": "حُفظت عمولة السوق: {percent}%.",
  "marketCommission.invalid": "اكتب نسبة بين 0 و30، مثل 3 أو 2.5.",
  "marketCommission.loadFailed": "تعذّر تحميل عمولة السوق.",
  "pricing.month.one": "شهر",
  "pricing.month.two": "شهران",
  "pricing.month.few": "أشهر",
  "pricing.month.many": "شهرًا",
  "pricing.freeMonths": "{months} مجاناً",
  "businessType.choose": "اختر نوع النشاط",
  "businessType.all": "كلّ الأنشطة",
  "delivery.applyAll.label": "سعر واحد لكلّ المحافظات",
  "delivery.applyAll.button": "طبّق على كلّ المحافظات",
  "delivery.applyAll.hint": "يغيّر السعر في المحافظات الثماني عشرة، ولا يغيّر أيّها مفعّل.",
  "delivery.applyAll.done": "صار سعر التوصيل {amount} د.ع في كلّ المحافظات.",
  "totp.owner.intro":
    "هذا الحساب يفتح المنصة كلها ولا أحد فوقه. عند التفعيل يطلب الدخول رمزاً متغيّراً من تطبيق مصادقة على هاتفك بعد كلمة المرور، فلا تكفي سرقة كلمة المرور وحدها.",
  "totp.owner.codesWhy":
    "فُعّلت المصادقة الثنائية. كل رمز من هذه العشرة يدخلك مرة واحدة إذا فقدت هاتفك، ثم يُستهلك. أنت مالك المنصة ولا أحد فوقك يعيد لك الوصول — هذه الرموز هي طريقك الوحيد للعودة.",
  "totp.codesExhausted":
    "لم يبق لك أي رمز استعادة. إن فقدت هاتفك الآن فلا سبيل للعودة — عطّل المصادقة بكلمة مرورك ثم أعد تفعيلها، فتُولَّد عشرة رموز جديدة.",
  "totp.owner.off": "غير مفعّلة — كلمة مرورك وحدها تفتح لوحة المنصة",
  "totp.merchant.intro":
    "اختياريّة. عند التفعيل يطلب دخولك إلى لوحة متاجرك رمزاً متغيّراً من تطبيق مصادقة على هاتفك بعد كلمة المرور، فلا تكفي سرقة كلمة المرور وحدها.",
  "totp.merchant.codesWhy":
    "فُعّلت المصادقة الثنائية. كل رمز من هذه العشرة يدخلك مرة واحدة إذا فقدت هاتفك، ثم يُستهلك. احفظها في مكان آمن بعيداً عن الهاتف.",
  "totp.merchant.off": "غير مفعّلة — كلمة مرورك وحدها تفتح لوحتك",
  "trustBadge.cod": "الدفع عند الاستلام",
  "trustBadge.returns": "الإرجاع متاح",
  "trustBadge.original": "منتجات أصليّة",
  "trustBadge.nationwide": "توصيل لكلّ المحافظات",
  "storefront.trust.title": "شارات الثقة",
  "storefront.trust.hint": "وعود يراها الزبون في شريط أسفل كلّ صفحة. اختر ما يصدق على متجرك فقط.",
  "storefront.trust.strip": "ما يقدّمه المتجر",
  "planComparison.title": "مقارنة الخطط",
  "planComparison.current": "خطتك",
  "planComparison.monthly": "السعر الشهريّ (د.ع)",
  "planComparison.annual": "السعر السنويّ (د.ع)",
  "planComparison.free": "مجاناً",
  "sellerBox.visit": "زيارة المتجر",
  "sellerBox.rating": "{rating} ({count} تقييم)",
  "sellerBox.response": "يردّ خلال {minutes} دقيقة عادةً",
  "sellerBox.call": "اتّصال",
  "sellerBox.whatsapp": "واتساب",
  "codOutstanding.title": "المبالغ المطلوبة من الناقلين",
  "codOutstanding.currency": "د.ع",
  "codOutstanding.hint":
    "نقد الدفع عند الاستلام الذي قبضه الناقلون خلال {days} يوماً ولم يصلك بعد (من أصل {collected} د.ع).",
  "codOutstanding.open": "مطابقة النقد",
  "market.followedStores": "متاجر أتابعها",
  "ratingSummary.title": "ما يقوله المشترون ({count} تقييم)",
  "ratingSummary.praise": "الأكثر مدحاً",
  "ratingSummary.complaints": "ما أزعج بعضهم",
  "annualMonths.title": "الاشتراك السنويّ",
  "annualMonths.hint":
    "عدد الأشهر المجّانيّة حين يدفع التاجر سنة كاملة. يسري على الدفعات السنويّة القادمة فقط.",
  "annualMonths.label": "الأشهر المجّانيّة في السنويّ لخطة {plan}",
  "annualMonths.save": "حفظ",
  "annualMonths.saved": "خطة {plan}: صارت الأشهر المجّانيّة في السنويّ {months}.",
  "annualMonths.invalid": "اكتب عدداً صحيحاً بين 0 و11.",
  "annualMonths.loadFailed": "تعذّر تحميل الخطط.",
} as const;

export type MessageKey = keyof typeof ar;
