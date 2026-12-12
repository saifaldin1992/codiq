/**
 * Phase 22 — the Arabic catalog, the platform's base language. Every word a screen shows is
 * meant to live here, keyed by where it is used; English and Sorani fill a copy of this table
 * in P27-9 (ق-95). Screens move onto it as they are touched; pnpm i18n:guard counts the Arabic
 * still written inside the code and lets that number fall, never rise.
 */
export const ar = {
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
