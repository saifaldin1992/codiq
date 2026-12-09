# خريطة الكود

<!-- مولَّد: node tools/code-map.mjs — لا يُحرَّر باليد. «لماذا هو» يُكتب في الأداة؛ الباقي يُقرأ من الكود. -->

أين كلّ شيء، ومن يعتمد على من. كيف يعمل النظام: [ARCHITECTURE.md](ARCHITECTURE.md). كيف تضيف وحدة: [`phase1-backend/src/modules/README.md`](../phase1-backend/src/modules/README.md). من رسالة خطأ إلى السطر: [DEBUGGING.md](DEBUGGING.md).

**قواعد الاعتماد** (يفرضها `pnpm deps:guard`): الواجهة والخادم لا يستورد أحدهما الآخر؛ `shared/` لأيٍّ منهما؛ الخدمات لا تستورد المسارات ولا الوحدات؛ والوحدة لا تصل إلى أخرى إلّا عبر ملفّاتها العليا.

«الأسطر» بلا الفارغة. «يستورد من» و«يستورده»: المجلّدات المجاورة في هذا الجدول.

## الواجهة

| المجلّد | لماذا هو | ملفّات | أسطر | يستورد من | يستورده |
|---|---|---|---|---|---|
| `client/src` | نقطة دخول الواجهة والتوجيه | 2 | 339 | components، components/ui، contexts، lib، pages | — |
| `client/src/components` | مكوّنات لوحات التاجر والمالك: كلّ شاشة وأجزاؤها | 163 | 39051 | components/ui، config، contexts، hooks، i18n، lib، messaging | client/src، dashboard، lib، market، pages |
| `client/src/components/ui` | مكتبة المكوّنات الأساسيّة (أزرار، نوافذ، حقول) — ما بقي منها مستعملاً | 16 | 1550 | contexts، hooks، i18n، lib | client/src، components، market، pages |
| `client/src/config` | مصدر القوائم الواحد لكلّ لوحة، ومرآة رموز الصلاحيّات | 5 | 1015 | — | components، pages |
| `client/src/contexts` | مزوّد الصفحة الفاتحة | 1 | 51 | — | client/src، components، components/ui |
| `client/src/dashboard` | جدول شاشات لوحة التاجر: المسار ← الشاشة | 1 | 217 | components | pages |
| `client/src/hooks` | خطّافات React المشتركة | 5 | 253 | — | components، components/ui، market، pages |
| `client/src/i18n` | كتالوج النصوص و`t()` — المرحلة 22 | 2 | 51 | — | components، components/ui، lib |
| `client/src/lib` | أدوات الواجهة: الطلب الواحد، وقراءة القوائم بالصفحات، ووقت بغداد، والتصدير | 27 | 3339 | components، i18n | client/src، components، components/ui، market، messaging، pages، phase1-backend/tests |
| `client/src/market` | واجهة السوق للمتسوّق: الصفحات والمكوّنات والسلّة والحساب | 73 | 13759 | components، components/ui، hooks، lib، messaging، shared | — |
| `client/src/messaging` | محادثة الرسائل المشتركة بين السوق ولوحة المتجر: الصفحة والبطاقات | 10 | 1135 | lib | components، market، pages |
| `client/src/pages` | الصفحات: لوحة التاجر ولوحة المالك وصفحة المتجر والكاشير — كلّ مسار صفحة | 43 | 11688 | components، components/ui، config، dashboard، hooks، lib، messaging، shared | client/src |

## الخادم

| المجلّد | لماذا هو | ملفّات | أسطر | يستورد من | يستورده |
|---|---|---|---|---|---|
| `phase1-backend/src` | نقطة دخول الخادم والإعداد | 2 | 117 | config، db، http، logging | phase1-backend/scripts، auth، demo، http، http/routes، modules/market-account، notifications، services/search، phase1-backend/tests |
| `phase1-backend/src/auth` | الهويّات الخمس وجلساتها والصلاحيّات وكلمات المرور والعامل الثاني | 19 | 3017 | phase1-backend/src، db، demo، events، http، logging، services، services/soft-delete | phase1-backend/scripts، db، demo، http، http/routes، http/schemas، modules/data-cells، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/merchant-team، modules/messaging، modules/platform-legal، modules/platform-modules، modules/product-previews، modules/store-collections، notifications، services، services/availability، services/delivery، services/entitlement، services/finance، services/orders، services/password-reset، services/soft-delete، services/storage، services/storefront، phase1-backend/tests |
| `phase1-backend/src/backup` | النسخ الاحتياطيّ المشفّر | 3 | 751 | — | phase1-backend/scripts |
| `phase1-backend/src/config` | تقرير إعداد النشر | 2 | 450 | — | phase1-backend/scripts، phase1-backend/src، http، server |
| `phase1-backend/src/db` | عميل القاعدة وإعادة المعاملة الخاسرة | 4 | 284 | auth | phase1-backend/scripts، phase1-backend/src، auth، http، http/routes، modules/data-cells، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/messaging، modules/platform-legal، notifications، services، services/availability، services/delivery، services/entitlement، services/finance، services/password-reset، services/search، services/soft-delete، services/storefront، phase1-backend/tests |
| `phase1-backend/src/demo` | وضع العرض | 1 | 139 | phase1-backend/src، auth | phase1-backend/scripts، auth، http، services، services/soft-delete |
| `phase1-backend/src/events` | أحداث المجال: ميزة تتفاعل مع أخرى دون أن تعدّلها | 1 | 103 | logging | auth، modules، modules/platform-modules، services، services/entitlement، services/finance، services/storefront، server |
| `phase1-backend/src/http` | تطبيق Express: الوسائط، وترجمة الأخطاء، والوثيقة المولَّدة | 13 | 2001 | phase1-backend/src، auth، config، db، demo، logging، modules، notifications، observability، services، services/search، services/soft-delete | phase1-backend/src، auth، http/routes، modules/data-cells، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/merchant-team، modules/messaging، modules/platform-legal، modules/platform-modules، modules/product-previews، modules/store-collections، phase1-backend/tests، server |
| `phase1-backend/src/http/routes` | مسارات الواجهة: كلّ مسار يتحقّق من الجلسة والصلاحيّة ثمّ ينادي خدمة | 29 | 5629 | phase1-backend/src، auth، db، http، http/schemas، notifications، services، services/entitlement، services/soft-delete | modules |
| `phase1-backend/src/http/schemas` | مخطّطات zod لأجسام الطلبات — ومنها تتولّد وثيقة الواجهة | 34 | 2009 | auth، services | http/routes، modules/merchant-team، modules/store-collections، services |
| `phase1-backend/src/jobs` | النبض الواحد لكلّ المهامّ المجدولة | 2 | 187 | logging | notifications، services، server |
| `phase1-backend/src/logging` | السجلّ المنظَّم وإخفاء البيانات الحسّاسة | 3 | 443 | — | phase1-backend/src، auth، events، http، jobs، modules/market-partner، modules/market-payments، modules/market-visual، modules/messaging، notifications، observability، services، services/soft-delete، services/storage، server |
| `phase1-backend/src/modules` | سجلّ الوحدات: كلّ ما تركّبه المنصّة فوق الأساس | 3 | 349 | events، http/routes، modules/data-cells، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/merchant-team، modules/messaging، modules/platform-legal، modules/platform-modules، modules/product-previews، modules/store-collections | http، modules/data-cells، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/merchant-team، modules/messaging، modules/platform-legal، modules/platform-modules، modules/product-previews، modules/store-collections |
| `phase1-backend/src/notifications` | الإشعارات: صندوق الإرسال والعامل والمزوّدون | 16 | 3162 | phase1-backend/src، auth، db، jobs، logging، modules/market-catalog، modules/market-stores، modules/messaging، services، services/delivery، services/entitlement، services/soft-delete | phase1-backend/scripts، http، http/routes، modules/market-account، services، services/password-reset، services/storefront، phase1-backend/tests |
| `phase1-backend/src/observability` | المراقب الخارجيّ (Sentry) | 1 | 148 | logging | http، server |
| `phase1-backend/src/services` | منطق المنصّة: الطلبات والمخزون والمال والمتجر والفريق — تحت المسارات والوحدات | 96 | 20658 | auth، db، demo، events، http/schemas، jobs، logging، notifications، services/availability، services/delivery، services/entitlement، services/finance، services/orders، services/password-reset، services/search، services/soft-delete، services/storage، services/storefront | phase1-backend/scripts، auth، http، http/routes، http/schemas، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/merchant-team، modules/messaging، modules/platform-legal، modules/product-previews، modules/store-collections، notifications، services/availability، services/delivery، services/entitlement، services/finance، services/orders، services/password-reset، services/soft-delete، services/storage، services/storefront، phase1-backend/tests، server |

## خدمات الخادم

| المجلّد | لماذا هو | ملفّات | أسطر | يستورد من | يستورده |
|---|---|---|---|---|---|
| `phase1-backend/src/services` | منطق المنصّة: الطلبات والمخزون والمال والمتجر والفريق — تحت المسارات والوحدات | 96 | 20658 | auth، db، demo، events، http/schemas، jobs، logging، notifications، services/availability، services/delivery، services/entitlement، services/finance، services/orders، services/password-reset، services/search، services/soft-delete، services/storage، services/storefront | phase1-backend/scripts، auth، http، http/routes، http/schemas، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/merchant-team، modules/messaging، modules/platform-legal، modules/product-previews، modules/store-collections، notifications، services/availability، services/delivery، services/entitlement، services/finance، services/orders، services/password-reset، services/soft-delete، services/storage، services/storefront، phase1-backend/tests، server |
| `phase1-backend/src/services/availability` | حالة المتجر والخدمات والصيانة | 5 | 1093 | auth، db، services، services/entitlement | services، services/entitlement |
| `phase1-backend/src/services/delivery` | التوصيل والتحصيل عند الباب: الحقول، والتسليم، وكشف المندوب، والتسوية | 4 | 505 | auth، db، services | notifications، services |
| `phase1-backend/src/services/entitlement` | الخطط وحدودها ونسخها، والاشتراكات | 7 | 1475 | auth، db، events، services، services/availability، services/soft-delete | http/routes، modules/market-stores، notifications، services، services/availability، phase1-backend/tests |
| `phase1-backend/src/services/finance` | دفتر القيود والتسويات والتقارير الماليّة | 3 | 705 | auth، db، events، services | modules/market-rewards، services |
| `phase1-backend/src/services/orders` | تصفية تصدير الطلبات | 1 | 51 | auth، services | services |
| `phase1-backend/src/services/password-reset` | استعادة كلمة المرور | 3 | 631 | auth، db، notifications، services | services |
| `phase1-backend/src/services/search` | البحث العربيّ في القاعدة | 3 | 596 | phase1-backend/src، db | http، modules/market-catalog، modules/market-help، services، services/storefront |
| `phase1-backend/src/services/soft-delete` | سلّة المحذوفات: الحذف والاسترجاع والتفريغ وسجلّ التدقيق | 8 | 2248 | auth، db، demo، logging، services | auth، http، http/routes، modules/merchant-team، notifications، services، services/entitlement، services/storefront، phase1-backend/tests |
| `phase1-backend/src/services/storage` | تخزين الملفّات (الصور والوصفات والمرفقات) على S3 | 6 | 580 | auth، logging، services | services |
| `phase1-backend/src/services/storefront` | واجهة المتجر: السلّة والدفع والطلبات والزبون | 10 | 2658 | auth، db، events، notifications، services، services/search، services/soft-delete | modules/market-account، modules/product-previews، services |

## الوحدات

| المجلّد | لماذا هو | ملفّات | أسطر | يستورد من | يستورده |
|---|---|---|---|---|---|
| `phase1-backend/src/modules` | سجلّ الوحدات: كلّ ما تركّبه المنصّة فوق الأساس | 3 | 349 | events، http/routes، modules/data-cells، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/merchant-team، modules/messaging، modules/platform-legal، modules/platform-modules، modules/product-previews، modules/store-collections | http، modules/data-cells، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/merchant-team، modules/messaging، modules/platform-legal، modules/platform-modules، modules/product-previews، modules/store-collections |
| `phase1-backend/src/modules/data-cells` | بيئات البيانات ومكان كلّ متجر (ADR-007) | 3 | 64 | auth، db، http، modules | modules |
| `phase1-backend/src/modules/market-account` | السوق — حساب المتسوّق وعناوينه ودخوله | 6 | 930 | phase1-backend/src، auth، db، http، modules، modules/market-catalog، modules/market-stores، notifications، services، services/storefront | modules، modules/market-cart، modules/market-help، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-support، modules/market-wheel، modules/messaging |
| `phase1-backend/src/modules/market-campaigns` | السوق — الحملات والعروض بالساعة | 7 | 816 | auth، db، http، modules، modules/market-catalog، modules/market-stores، services | modules |
| `phase1-backend/src/modules/market-cart` | السوق — السلّة الموحّدة والدفع لكلّ متجر | 12 | 1437 | auth، db، http، modules، modules/market-account، modules/market-orders، modules/market-payments، modules/market-rewards، modules/market-stores، services | modules، modules/market-partner |
| `phase1-backend/src/modules/market-catalog` | السوق — المنتجات والأصناف والبحث | 8 | 1100 | auth، db، http، modules، modules/market-payments، modules/market-stores، services، services/search | modules، modules/market-account، modules/market-campaigns، modules/market-help، modules/market-home، modules/market-reels، modules/market-stores، modules/market-visual، notifications |
| `phase1-backend/src/modules/market-geo` | السوق — المحافظات والمناطق والقرب | 3 | 58 | db، http، modules، services | modules |
| `phase1-backend/src/modules/market-help` | السوق — المساعدة والتواصل والملاحظات | 6 | 1140 | auth، db، http، modules، modules/market-account، modules/market-catalog، modules/market-stores، services، services/search | modules، modules/messaging |
| `phase1-backend/src/modules/market-home` | السوق — الصفحة الرئيسة: البانرات والمجموعات والأقسام | 5 | 1220 | auth، db، http، modules، modules/market-catalog، modules/market-stores، services | modules |
| `phase1-backend/src/modules/market-orders` | السوق — ما بعد البيع: المراحل والإلغاء والإرجاع والتقييم | 8 | 886 | auth، db، http، modules، modules/market-account، services | modules، modules/market-cart، modules/messaging |
| `phase1-backend/src/modules/market-partner` | السوق — دخول التطبيق الشريك وروابط الدفع | 7 | 629 | auth، db، http، logging، modules، modules/market-account، modules/market-cart، modules/market-payments، modules/market-stores، services | modules |
| `phase1-backend/src/modules/market-payments` | السوق — الدفع بالبطاقة والتقسيط | 12 | 1117 | auth، db، http، logging، modules، modules/market-account، services | phase1-backend/scripts، modules، modules/market-cart، modules/market-catalog، modules/market-partner |
| `phase1-backend/src/modules/market-reels` | السوق — المقاطع القصيرة | 6 | 744 | auth، db، http، modules، modules/market-account، modules/market-catalog، services | modules |
| `phase1-backend/src/modules/market-rewards` | السوق — الكوبونات والنقاط والمستويات | 8 | 831 | auth، db، http، modules، modules/market-account، modules/market-stores، services، services/finance | modules، modules/market-cart، modules/market-wheel |
| `phase1-backend/src/modules/market-stores` | السوق — دليل المتاجر وصفحة المتجر وترتيبه | 11 | 2069 | auth، db، http، modules، modules/market-catalog، services، services/entitlement | modules، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-help، modules/market-home، modules/market-partner، modules/market-rewards، modules/market-visual، modules/messaging، notifications |
| `phase1-backend/src/modules/market-support` | السوق — تذاكر الدعم ومرفقاتها | 6 | 956 | auth، db، http، modules، modules/market-account، services | modules، modules/messaging |
| `phase1-backend/src/modules/market-visual` | السوق — البحث بالصورة | 4 | 297 | auth، db، http، logging، modules، modules/market-catalog، modules/market-stores، services | phase1-backend/scripts، modules |
| `phase1-backend/src/modules/market-wheel` | السوق — عجلة الجوائز | 7 | 940 | auth، db، http، modules، modules/market-account، modules/market-rewards، services | modules |
| `phase1-backend/src/modules/merchant-team` | فريق التاجر فوق متاجره — المدير والمحاسب | 2 | 114 | auth، http، http/schemas، modules، services، services/soft-delete | modules |
| `phase1-backend/src/modules/messaging` | الرسائل — المتجر وزبونه والمساعد، ولكلّ متجر رسائله | 26 | 3739 | auth، db، http، logging، modules، modules/market-account، modules/market-help، modules/market-orders، modules/market-stores، modules/market-support، services | modules، notifications |
| `phase1-backend/src/modules/platform-legal` | الشروط والخصوصية وشروط التجّار | 7 | 403 | auth، db، http، modules، services | modules |
| `phase1-backend/src/modules/platform-modules` | تشغيل الوحدات وإيقافها من لوحة المالك | 3 | 42 | auth، events، http، modules | modules |
| `phase1-backend/src/modules/product-previews` | رابط معاينة المنتج غير المنشور ٢٤ ساعة | 2 | 79 | auth، http، modules، services، services/storefront | modules |
| `phase1-backend/src/modules/store-collections` | مجموعات المتجر اليدويّة على واجهته | 2 | 100 | auth، http، http/schemas، modules، services | modules |

## حول البرنامجين

| المجلّد | لماذا هو | ملفّات | أسطر | يستورد من | يستورده |
|---|---|---|---|---|---|
| `phase1-backend/scripts` | سكربتات التشغيل: توليد الوثيقة، والبذر، والنسخ | 16 | 4911 | phase1-backend/src، auth، backup، config، db، demo، modules/market-payments، modules/market-visual، notifications، services | phase1-backend/tests |
| `phase1-backend/tests` | الاختبارات والحرّاس — كلّها يشغّلها CI (`ci-wiring`) | 292 | 87764 | lib، phase1-backend/scripts، phase1-backend/src، auth، db، http، notifications، services، services/entitlement، services/soft-delete، tools | — |
| `prisma` | مخطّط القاعدة وهجراتها (ما بعد `RELEASED` لم يُنشر) | 136 | 11698 | — | — |
| `server` | العمليّتان في الحاوية: الخادم وعامل الإشعارات | 2 | 436 | config، events، http، jobs، logging، observability، services | — |
| `shared` | ما يتشاركه البرنامجان: توحيد النصّ العربيّ للبحث | 1 | 193 | — | market، pages |
| `tools` | أدوات المراجعة: الشكل، والتكرار، وغير المستعمل، والمدقّق، والتقرير، وهذه الخريطة | 14 | 1905 | — | phase1-backend/tests |
