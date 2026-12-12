/**
 * What each folder of the repository is FOR — one line each, written by hand. Read by the code
 * map (docs/CODE_MAP.md) and each module's README; the rest of both is read from the code.
 */
/** Folder → what it is for. A file belongs to the longest folder here that contains it. */
export const UNITS = {
  // the client
  "client/src/pages": "الصفحات: لوحة التاجر ولوحة المالك وصفحة المتجر والكاشير — كلّ مسار صفحة",
  "client/src/components": "مكوّنات لوحات التاجر والمالك: كلّ شاشة وأجزاؤها",
  "client/src/components/ui":
    "مكتبة المكوّنات الأساسيّة (أزرار، نوافذ، حقول) — ما بقي منها مستعملاً",
  "client/src/market": "واجهة السوق للمتسوّق: الصفحات والمكوّنات والسلّة والحساب",
  "client/src/messaging": "محادثة الرسائل المشتركة بين السوق ولوحة المتجر: الصفحة والبطاقات",
  "client/src/dashboard": "جدول شاشات لوحة التاجر: المسار ← الشاشة",
  "client/src/config": "مصدر القوائم الواحد لكلّ لوحة، ومرآة رموز الصلاحيّات",
  "client/src/lib": "أدوات الواجهة: الطلب الواحد، وقراءة القوائم بالصفحات، ووقت بغداد، والتصدير",
  "client/src/hooks": "خطّافات React المشتركة",
  "client/src/i18n": "كتالوج النصوص و`t()` — المرحلة 22",
  "client/src/contexts": "مزوّد الصفحة الفاتحة",
  "client/src": "نقطة دخول الواجهة والتوجيه",
  // the server
  "phase1-backend/src/http/routes":
    "مسارات الواجهة: كلّ مسار يتحقّق من الجلسة والصلاحيّة ثمّ ينادي خدمة",
  "phase1-backend/src/http/schemas": "مخطّطات zod لأجسام الطلبات — ومنها تتولّد وثيقة الواجهة",
  "phase1-backend/src/http": "تطبيق Express: الوسائط، وترجمة الأخطاء، والوثيقة المولَّدة",
  "phase1-backend/src/services":
    "منطق المنصّة: الطلبات والمخزون والمال والمتجر والفريق — تحت المسارات والوحدات",
  "phase1-backend/src/services/availability": "حالة المتجر والخدمات والصيانة",
  "phase1-backend/src/services/delivery":
    "التوصيل والتحصيل عند الباب: الحقول، والتسليم، وكشف المندوب، والتسوية",
  "phase1-backend/src/services/entitlement": "الخطط وحدودها ونسخها، والاشتراكات",
  "phase1-backend/src/services/finance": "دفتر القيود والتسويات والتقارير الماليّة",
  "phase1-backend/src/services/orders": "تصفية تصدير الطلبات",
  "phase1-backend/src/services/password-reset": "استعادة كلمة المرور",
  "phase1-backend/src/services/search": "البحث العربيّ في القاعدة",
  "phase1-backend/src/services/soft-delete":
    "سلّة المحذوفات: الحذف والاسترجاع والتفريغ وسجلّ التدقيق",
  "phase1-backend/src/services/storage": "تخزين الملفّات (الصور والوصفات والمرفقات) على S3",
  "phase1-backend/src/services/storefront": "واجهة المتجر: السلّة والدفع والطلبات والزبون",
  "phase1-backend/src/modules": "سجلّ الوحدات: كلّ ما تركّبه المنصّة فوق الأساس",
  "phase1-backend/src/modules/market-account": "السوق — حساب المتسوّق وعناوينه ودخوله",
  "phase1-backend/src/modules/market-campaigns": "السوق — الحملات والعروض بالساعة",
  "phase1-backend/src/modules/market-cart": "السوق — السلّة الموحّدة والدفع لكلّ متجر",
  "phase1-backend/src/modules/market-catalog": "السوق — المنتجات والأصناف والبحث",
  "phase1-backend/src/modules/market-geo": "السوق — المحافظات والمناطق والقرب",
  "phase1-backend/src/modules/market-help": "السوق — المساعدة والتواصل والملاحظات",
  "phase1-backend/src/modules/platform-legal": "الشروط والخصوصية وشروط التجّار",
  "phase1-backend/src/modules/market-home": "السوق — الصفحة الرئيسة: البانرات والمجموعات والأقسام",
  "phase1-backend/src/modules/market-orders":
    "السوق — ما بعد البيع: المراحل والإلغاء والإرجاع والتقييم",
  "phase1-backend/src/modules/market-partner": "السوق — دخول التطبيق الشريك وروابط الدفع",
  "phase1-backend/src/modules/market-payments": "السوق — الدفع بالبطاقة والتقسيط",
  "phase1-backend/src/modules/market-reels": "السوق — المقاطع القصيرة",
  "phase1-backend/src/modules/market-rewards": "السوق — الكوبونات والنقاط والمستويات",
  "phase1-backend/src/modules/market-stores": "السوق — دليل المتاجر وصفحة المتجر وترتيبه",
  "phase1-backend/src/modules/market-support": "السوق — تذاكر الدعم ومرفقاتها",
  "phase1-backend/src/modules/market-visual": "السوق — البحث بالصورة",
  "phase1-backend/src/modules/messaging": "الرسائل — المتجر وزبونه والمساعد، ولكلّ متجر رسائله",
  "phase1-backend/src/modules/merchant-team": "فريق التاجر فوق متاجره — المدير والمحاسب",
  "phase1-backend/src/modules/store-collections": "مجموعات المتجر اليدويّة على واجهته",
  "phase1-backend/src/modules/product-previews": "رابط معاينة المنتج غير المنشور ٢٤ ساعة",
  "phase1-backend/src/modules/delivery-rates": "سعر توصيل واحد لكلّ المحافظات بخطوة واحدة",
  "phase1-backend/src/modules/market-wheel": "السوق — عجلة الجوائز",
  "phase1-backend/src/modules/platform-modules": "تشغيل الوحدات وإيقافها من لوحة المالك",
  "phase1-backend/src/modules/data-cells": "بيئات البيانات ومكان كلّ متجر (ADR-007)",
  "phase1-backend/src/auth": "الهويّات الخمس وجلساتها والصلاحيّات وكلمات المرور والعامل الثاني",
  "phase1-backend/src/notifications": "الإشعارات: صندوق الإرسال والعامل والمزوّدون",
  "phase1-backend/src/jobs": "النبض الواحد لكلّ المهامّ المجدولة",
  "phase1-backend/src/events": "أحداث المجال: ميزة تتفاعل مع أخرى دون أن تعدّلها",
  "phase1-backend/src/db": "عميل القاعدة وإعادة المعاملة الخاسرة",
  "phase1-backend/src/logging": "السجلّ المنظَّم وإخفاء البيانات الحسّاسة",
  "phase1-backend/src/backup": "النسخ الاحتياطيّ المشفّر",
  "phase1-backend/src/config": "تقرير إعداد النشر",
  "phase1-backend/src/demo": "وضع العرض",
  "phase1-backend/src/observability": "المراقب الخارجيّ (Sentry)",
  "phase1-backend/src": "نقطة دخول الخادم والإعداد",
  // around them
  "phase1-backend/tests": "الاختبارات والحرّاس — كلّها يشغّلها CI (`ci-wiring`)",
  "phase1-backend/scripts": "سكربتات التشغيل: توليد الوثيقة، والبذر، والنسخ",
  server: "العمليّتان في الحاوية: الخادم وعامل الإشعارات",
  shared: "ما يتشاركه البرنامجان: توحيد النصّ العربيّ للبحث",
  prisma: "مخطّط القاعدة وهجراتها (ما بعد `RELEASED` لم يُنشر)",
  tools: "أدوات المراجعة: الشكل، والتكرار، وغير المستعمل، والمدقّق، والتقرير، وهذه الخريطة",
};
