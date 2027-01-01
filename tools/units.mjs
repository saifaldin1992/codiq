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
  "phase1-backend/src/services/plan-fit": "ق-559: ما يبقى على باقة أصغر، وعودته كما كان",
  "phase1-backend/src/services/idle-stores": "ق-562: المتجر المجاني المهجور: إخفاؤه وعودته",
  "phase1-backend/src/services/export":
    "النسخة الكاملة من بيانات المتجر (ح-6): أوراق CSV وملف ZIP",
  "phase1-backend/src/services/whatsapp":
    "رسائل واتساب الجاهزة: نصوصها وروابطها ورسالة المندوب (يرسلها الشخص من واتسابه)",
  "phase1-backend/src/services/work": "الشغل الثقيل: الدور والملفّات المؤقّتة (ق-428)",
  "phase1-backend/src/services/product-sheet":
    "ملف المنتجات: قراءة Excel وCSV وكتابتهما بأسماء الأعمدة العربية (ق-495)",
  "phase1-backend/src/services/finance": "دفتر القيود والتسويات والتقارير الماليّة",
  "phase1-backend/src/services/returns": "مهلة الإرجاع وطلب الاستبدال بلا ثمن (ق-315)",
  "phase1-backend/src/services/orders":
    "تصفية قائمة الطلبات وتصديرها، وسجلّ الزبون عند الباب (ج-12)",
  "phase1-backend/src/services/password-reset": "استعادة كلمة المرور",
  "phase1-backend/src/services/message-credit":
    "رصيد رسائل التاجر: كم في شهره، وماذا أخذ منه كلّ رمز، وما أضافه المالك (ق-516)",
  "phase1-backend/src/services/phone-codes":
    "رمز تأكيد الرقم أو البريد: الإرسال والقراءة والأجهزة وصاحب الرقم (ق-515)",
  "phase1-backend/src/services/search": "البحث العربيّ في القاعدة",
  "phase1-backend/src/services/soft-delete":
    "سلّة المحذوفات: الحذف والاسترجاع والتفريغ وسجلّ التدقيق",
  "phase1-backend/src/services/reviews":
    "صور المراجعات (س-6): الإضافة والحذف والعرض تحت قواعد المراجعة",
  "phase1-backend/src/services/storage": "تخزين الملفّات (الصور والوصفات والمرفقات) على S3",
  "phase1-backend/src/services/storefront": "واجهة المتجر: السلّة والدفع والطلبات والزبون",
  "phase1-backend/src/services/landing": "قواعد قالب صفحة الإعلان (م-1)",
  "phase1-backend/src/services/bundles": "توزيع خصم الحزمة على أسطرها (م-4)",
  "phase1-backend/src/modules": "سجلّ الوحدات: كلّ ما تركّبه المنصّة فوق الأساس",
  "phase1-backend/src/modules/customer-reliability": "موثوقيّة الزبون في المنصّة كلّها (ق-365)",
  "phase1-backend/src/modules/platform-customers": "زبائن المنصّة بالهاتف، للمالك (ق-366)",
  "phase1-backend/src/modules/platform-mail": "رسائل لم تصل وزرّ «أعد الإرسال» (ق-427)",
  "phase1-backend/src/modules/market-account": "السوق — حساب المتسوّق وعناوينه ودخوله",
  "phase1-backend/src/modules/market-campaigns": "السوق — الحملات والعروض بالساعة",
  "phase1-backend/src/modules/market-cart": "السوق — السلّة الموحّدة والدفع لكلّ متجر",
  "phase1-backend/src/modules/market-catalog": "السوق — المنتجات والأصناف والبحث",
  "phase1-backend/src/modules/market-geo": "السوق — المحافظات والمناطق والقرب",
  "phase1-backend/src/modules/market-help": "السوق — المساعدة والتواصل والملاحظات",
  "phase1-backend/src/modules/platform-identity":
    "الهوية البصرية لكودك: ألوانه وخطّه وأزراره وشعاره وأيقونته، بنسخ",
  "phase1-backend/src/modules/brand-agency": "شارة «وكيل معتمد» لعلامة واحدة، بعد مراجعة ورقتها",
  "phase1-backend/src/modules/category-look": "أقسام المتجر: صورتها وترتيبها وإخفاؤها",
  "phase1-backend/src/modules/store-look":
    "هوية المتجر: شعاره ولونه وخطّه وأيقونته وغلافه بحفظ واحد",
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
  "phase1-backend/src/modules/link-sharing": "صورة الرابط حين يُشارَك في واتساب وفيسبوك",
  "phase1-backend/src/modules/ads-catalog": "ملف منتجات المتجر الذي تقرؤه ميتا وتيك توك",
  "phase1-backend/src/modules/meta-purchases": "ما تُخبَر به ميتا عن طلب وافق زبونه",
  "phase1-backend/src/modules/delivery-rates": "سعر توصيل واحد لكلّ المحافظات بخطوة واحدة",
  "phase1-backend/src/modules/product-costs": "كلفة كلّ متغيّر (خاصّة بالتاجر) وربح البضاعة",
  "phase1-backend/src/modules/product-insights": "أداء المنتج: مبيعه وربحه وتقييمه وآخر طلباته",
  "phase1-backend/src/modules/product-numbers": "الباقي من المنتج وكم بيع منه، كما يراهما الزبون",
  "phase1-backend/src/modules/digital-products": "رموز ومحتوى يُسلَّمان بعد الدفع",
  "phase1-backend/src/modules/merchant-indicators": "مؤشّرات الرئيسيّة مقارنةً بالفترة السابقة",
  "phase1-backend/src/modules/manual-orders": "الطلب الذي يُدخله التاجر باليد لزبون اتّصل أو راسل",
  "phase1-backend/src/modules/landing-orders": "طلب الضيف من صفحة منتج فتحها إعلان",
  "phase1-backend/src/modules/product-bundles": "الحزم: عدّة منتجات بسعر واحد خلف رابط",
  "phase1-backend/src/modules/store-identity": "توثيق هويّة المتجر: شرط البقاء في السوق (ل-6)",
  "phase1-backend/src/modules/platform-brands": "علامات المنصّة وصفحة العلامة في السوق (ك-3)",
  "phase1-backend/src/modules/plan-switches": "ميزات الباقة وقفل ما لا تفتحه (ل-13)",
  "phase1-backend/src/modules/platform-landing": "شهادات التجّار وأرقام الصفحة التعريفيّة (ع-13)",
  "phase1-backend/src/modules/order-board": "عدّادات تبويبات حالة الطلبات تحت الفلاتر المعروضة",
  "phase1-backend/src/modules/message-credit":
    "صفحة «رصيد الرسائل» عند التاجر، و«رصيد رسائل التجار» عند المالك (ق-516، ق-517)",
  "phase1-backend/src/modules/customer-sign-in":
    "دخول الزبون في متجر التاجر برمز على رقمه أو بريده (ق-519)",
  "phase1-backend/src/modules/till":
    "شاشة الكاشير بجانب البيع نفسه: الرمز الممسوح، والوصل، والإرجاع، وإغلاق اليوم (ق-520)",
  "phase1-backend/src/modules/phone-codes": "رمز يؤكّد رقم الزبون قبل أوّل طلب، وصفحة صاحب الرقم",
  "phase1-backend/src/modules/order-contact": "التأكيد مع الزبون قبل التجهيز (ق-473)",
  "phase1-backend/src/modules/merchant-attention": "ما ينتظر المتجر: نقاط القائمة وعدّاد المتابعة",
  "phase1-backend/src/modules/invoice-settings": "مخصِّص الفاتورة: الترويسة والتذييل وما يُطبع",
  "phase1-backend/src/modules/customer-invoice": "فاتورة الزبون: ينزّل فاتورة طلبه من حسابه",
  "phase1-backend/src/modules/store-brands": "العلامات التجاريّة: علامات المتجر والتصفّح بها",
  "phase1-backend/src/modules/product-images": "صور منتج محفوظ: حذف صورة وترتيب الصور",
  "phase1-backend/src/modules/product-options":
    "القياسات والألوان: كلّ التركيبات برموزها في ضغطة واحدة (ق-530)، والقوائم المحفوظة (ق-531)",
  "phase1-backend/src/modules/price-table":
    "جدول المنتجات: الكلفة والسعر والربح، وتعديل أسعار كثيرة معاً (ق-532)",
  "phase1-backend/src/modules/stock-count":
    "جرد المخزون: العدّ، والفرق، وتصحيحه بموافقة التاجر (ق-534)",
  "phase1-backend/src/modules/stock-table":
    "جدول المخزون: الموجود والمحجوز والمتاح لكلّ قياس، وملفّه (ق-533)",
  "phase1-backend/src/modules/product-sale": "الخصم المجدول: نسبة بين تاريخين ويعود السعر وحده",
  "phase1-backend/src/modules/delivery-stages": "مراحل التوصيل التي يستعملها المتجر من قائمة ثابتة",
  "phase1-backend/src/modules/store-couriers": "مناديب المتجر بأسمائهم وهواتفهم ومحافظاتهم",
  "phase1-backend/src/modules/merchant-profile": "ملفّ التاجر: اسمه واسم نشاطه في مكانهما",
  "phase1-backend/src/modules/customer-groups": "مجموعات العملاء اليدويّة (VIP، جملة…) وأعضاؤها",
  "phase1-backend/src/modules/customer-birthday": "تاريخ ميلاد الزبون الاختياريّ (ق-316)",
  "phase1-backend/src/modules/marketing-choice": "كلمة الزبون في عروض المتجر على بريده (ق-483)",
  "phase1-backend/src/modules/return-policy": "مدّة الإرجاع التي يحدّدها المتجر (ق-315)",
  "phase1-backend/src/modules/push-notifications": "إشعارات الهاتف للمتسوّق والتاجر (ق-322، ق-566)",
  "phase1-backend/src/modules/api-keys": "مفاتيح API للمتجر (ق-323)",
  "phase1-backend/src/modules/store-webhooks": "روابط Webhooks للمتجر (ق-331)",
  "phase1-backend/src/modules/platform-monitoring":
    "مراقبة المنصّة للمالك: الضوء والأعطال والدخول والتنبيهات (ق-529)",
  "phase1-backend/src/modules/platform-status": "صفحة حالة المنصّة العامّة (ق-332)",
  "phase1-backend/src/modules/job-clock": "باب ساعة كلاودفلير: يبدأ المهام التلقائيّة (ق-574)",
  "phase1-backend/src/modules/email-change": "تغيير بريد الدخول بتأكيد من البريدين (ق-417)",
  "phase1-backend/src/modules/customer-erasure":
    "حذف الزبون حسابه: يُمحى من هو ويبقى ما اشترى (ق-420)",
  "phase1-backend/src/modules/store-domains": "نطاق المتجر الخاصّ عبر Cloudflare for SaaS (ق-334)",
  "phase1-backend/src/modules/web-vitals": "سرعة الصفحات عند الزوّار الحقيقيّين، بلا هويّة (ق-327)",
  "phase1-backend/src/modules/store-export": "النسخة الكاملة من بيانات المتجر في ملفّ ZIP واحد",
  "phase1-backend/src/modules/store-roles": "أدوار الفريق التي يسمّيها المتجر وتسليمها للموظّفين",
  "phase1-backend/src/modules/merchant-security": "التحقّق بخطوتين للتاجر: تفعيله وإيقافه",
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
  "phase1-backend/scripts/seed": "ما تشترك به بذرة العرض وبذرة الموقع التجريبيّ، وتجّاره",
  "phase1-backend/scripts": "سكربتات التشغيل: توليد الوثيقة، والبذر، والنسخ",
  server: "العمليّتان في الحاوية: الخادم وعامل الإشعارات",
  shared: "ما يتشاركه البرنامجان: كلّ قاعدةٍ يطبّقانها معاً، مكتوبةٌ مرّةً واحدة",
  prisma: "مخطّط القاعدة وهجراتها (ما بعد `RELEASED` لم يُنشر)",
  tools: "أدوات المراجعة: الشكل، والتكرار، وغير المستعمل، والمدقّق، والتقرير، وهذه الخريطة",
};
