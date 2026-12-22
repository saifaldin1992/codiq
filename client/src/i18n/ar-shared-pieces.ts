/**
 * ق-386 — the words of the pieces the big screens share. Imported directly by those pieces (they
 * load lazily), so the entry bundle does not carry them.
 */
export const arSharedPieces = {
  refresh: "تحديث",
  from: "من",
  to: "إلى",
  save: "حفظ",
  cancel: "إلغاء",
  edit: "تعديل",
  delete: "حذف",
  remove: "إزالة",
  merchantEmail: "بريد التاجر",
  storeSlug: "رابط المتجر (slug)",
  policyAuto: "تفعيل تلقائي",
  policyManual: "بموافقتي أولاً",
  policyAutoMeans: "كل تسجيل جديد يُفعّل متجره فوراً على الخطة المجانية.",
  policyManualMeans: "التسجيلات الجديدة تنتظر موافقتك؛ لا دخول ولا متجر فعال قبلها.",
};

/** The storefront's own, apart so that a shopper does not download the dashboards' words. */
export const arStorefrontPieces = {
  crumbs: "مسار التصفح",
  home: "الرئيسية",
  products: "المنتجات",
  signIn: "تسجيل الدخول",
};
