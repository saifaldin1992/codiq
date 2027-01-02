# من رسالة الخطأ إلى السطر المسؤول

<!-- مولَّد: node tools/error-index.mjs — النصّ في الأداة، والجدولان من الكود. لا يُحرَّر باليد. -->

أين كلّ شيء: [CODE_MAP.md](CODE_MAP.md). كيف يعمل: [ARCHITECTURE.md](ARCHITECTURE.md).

## ١. ما يراه الشخص، وما يحمله الردّ

كلّ خطأ يصل بمغلّف واحد:

```json
{ "error": { "code": "ORDER_NOT_FOUND", "message": "…بالعربيّ…", "requestId": "9f2c4a1b7d3e8056" } }
```

- **`code`** هو العقد: الواجهة والترجمة تبنيان عليه، لا على نصّ الرسالة. رمزٌ واحد لمعنى واحد
  (`pnpm error:codes`).
- **`requestId`** يولّده الخادم لكلّ طلب (لا يقبله من الخارج)، ويعود أيضاً في الترويسة
  `x-request-id` — حتّى لردّ ناجح.
- الشاشات لا تعرض `requestId` للمستخدم اليوم: يُقرأ من أدوات المتصفّح (الشبكة ← الطلب ←
  الترويسات أو جسم الردّ).

## ٢. من `requestId` إلى السجلّ

الخادم يكتب سطر JSON واحداً لكلّ حدث على stdout (`phase1-backend/src/logging/logger.ts`):

```json
{"level":"error","message":"request.failed","requestId":"9f2c4a1b7d3e8056","ctx":{"route":"…"}}
```

ابحث في سجلّ الاستضافة عن `requestId` نفسه: كلّ سطر لذلك الطلب يحمله، ومعه المسار. الأرقام
والبريد والرموز السرّيّة مُخفاة قبل الكتابة (`logging/redact.ts`). خطأ ٥٠٠ `INTERNAL_ERROR`
يُكتب دائماً بسطر `error`؛ الأخطاء المتوقَّعة (٤xx) لا تُكتب سطراً لكلّ منها.

## ٣. من الرمز إلى الملفّ

الجدول في آخر هذه الصفحة: لكلّ رمز حالته ورسالته والملفّات التي ترميه. افتح الملفّ وابحث عن
الرمز بين علامتي تنصيص. رمزٌ لا تجده هنا يأتي من مكتبة أو من الوسائط (`http/errors.ts`).

## ٤. أثبت الخطأ باختبار، وشغّله وحده

اختبار يفشل قبل الإصلاح وينجح بعده (قاعدة المراجعة). لكلّ جزء من الخادم الاختبارات التي تستورده
أو تحمل اسمه؛ واحدٌ منها يُشغَّل وحده:

```bash
service postgresql start                       # قاعدة الاختبار محلّيّاً
export CODIQ_TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/codiq_ci_test
pnpm phase1:db:migrate                         # الهجرات على قاعدة فارغة
pnpm market:cart                               # اختبار واحد
```

الحرّاس (`*.guard.mjs`) لا تحتاج قاعدة. `pnpm verify` يشغّل السريع منها كلّه.

| الجزء | الاختبارات |
|---|---|
| `auth` | `pnpm account-protection:test`، `pnpm banners:test`، `pnpm cloudflare:clock`، `pnpm domains:test`، `pnpm error:mapping`، `pnpm identity:boundary`، `pnpm keys:rotation`، `pnpm list:unit`، `pnpm logging:guard`، `pnpm market:account:browser`، `pnpm market:password`، `pnpm merchant-account:test`، `pnpm merchant-invitation:browser`، `pnpm merchant-totp:test`، `pnpm merchant:home`، `pnpm messaging:model`، `pnpm messaging:platform`، `pnpm messaging:team`، `pnpm money-screens:browser`، `pnpm password:hash`، `pnpm password:policy`، `pnpm password:unit`، `pnpm payments:methods`، `pnpm pc1:test`، `pnpm pg2:test`، `pnpm pg3:test`، `pnpm phase13:test`، `pnpm phase14:test`، `pnpm phase15:test`، `pnpm phase16:test`، `pnpm phase17:browser`، `pnpm phase17:test`، `pnpm phase19a:test`، `pnpm phase19b:test`، `pnpm phase6:test`، `pnpm phase8a:test`، `pnpm phase8b:browser`، `pnpm phase9a:test`، `pnpm phone:test`، `pnpm plans:test`، `pnpm platform-alerts:test`، `pnpm platform-directory:test`، `pnpm platform-monitoring:browser`، `pnpm platform-monitoring:test`، `pnpm pos:test`، `pnpm pr1:test`، `pnpm ps1:browser`، `pnpm ps1:test`، `pnpm review:fixes`، `pnpm secret:tamper`، `pnpm storefront:config`، `pnpm suspension:test`، `pnpm totp:qr`، `pnpm totp:rfc`، `pnpm typed:digits` |
| `modules/ads-catalog` | — |
| `modules/api-keys` | — |
| `modules/brand-agency` | `pnpm brand-agency:test` |
| `modules/category-look` | — |
| `modules/customer-birthday` | — |
| `modules/customer-erasure` | `pnpm customer-erasure:test`، `pnpm market-number:test`، `pnpm whatsapp:ready` |
| `modules/customer-groups` | — |
| `modules/customer-invoice` | — |
| `modules/customer-reliability` | — |
| `modules/customer-sign-in` | — |
| `modules/data-cells` | — |
| `modules/delivery-rates` | — |
| `modules/delivery-stages` | — |
| `modules/digital-products` | — |
| `modules/email-change` | — |
| `modules/invoice-settings` | — |
| `modules/job-clock` | — |
| `modules/landing-orders` | `pnpm landing-orders:test` |
| `modules/link-sharing` | — |
| `modules/manual-orders` | `pnpm manual-orders:test` |
| `modules/market-account` | `pnpm market:account`، `pnpm market:account:browser`، `pnpm phone-codes:test` |
| `modules/market-campaigns` | `pnpm campaign-days:unit`، `pnpm market:campaigns`، `pnpm market:campaigns:browser` |
| `modules/market-cart` | `pnpm market:cart`، `pnpm market:cart:browser`، `pnpm market:choices`، `pnpm market:partner`، `pnpm market:password` |
| `modules/market-catalog` | `pnpm baghdad-windows:test`، `pnpm market:catalog`، `pnpm market:catalog:browser`، `pnpm market:home`، `pnpm market:price` |
| `modules/market-geo` | `pnpm market:foundation`، `pnpm market:map` |
| `modules/market-help` | `pnpm market:help`، `pnpm market:help:browser` |
| `modules/market-home` | `pnpm market:home`، `pnpm market:home:browser` |
| `modules/market-orders` | `pnpm market:orders`، `pnpm market:orders:browser` |
| `modules/market-partner` | `pnpm market:partner`، `pnpm market:partner:browser` |
| `modules/market-payments` | `pnpm market:payments`، `pnpm market:payments:browser`، `pnpm store:card:test` |
| `modules/market-reels` | `pnpm market:reels`، `pnpm market:reels:browser` |
| `modules/market-rewards` | `pnpm market:rewards`، `pnpm market:rewards:browser` |
| `modules/market-stores` | `pnpm backend:review`، `pnpm baghdad-windows:test`، `pnpm market:map`، `pnpm market:orders`، `pnpm market:score`، `pnpm market:stores`، `pnpm market:stores:browser` |
| `modules/market-support` | `pnpm market:support`، `pnpm market:support:browser` |
| `modules/market-visual` | `pnpm market:visual`، `pnpm market:visual:browser` |
| `modules/market-wheel` | `pnpm market:wheel`، `pnpm market:wheel:browser` |
| `modules/marketing-choice` | — |
| `modules/merchant-attention` | — |
| `modules/merchant-indicators` | — |
| `modules/merchant-profile` | — |
| `modules/merchant-security` | — |
| `modules/merchant-team` | — |
| `modules/message-credit` | — |
| `modules/messaging` | `pnpm messaging:desk`، `pnpm messaging:platform` |
| `modules/meta-purchases` | `pnpm meta-purchases:test` |
| `modules/order-board` | — |
| `modules/order-contact` | — |
| `modules/phone-codes` | — |
| `modules/plan-switches` | `pnpm plan-switches:test` |
| `modules/platform-brands` | `pnpm platform-brands:test` |
| `modules/platform-customers` | — |
| `modules/platform-identity` | — |
| `modules/platform-landing` | `pnpm platform-landing:test` |
| `modules/platform-legal` | — |
| `modules/platform-mail` | — |
| `modules/platform-modules` | `pnpm events:test` |
| `modules/platform-monitoring` | — |
| `modules/platform-status` | — |
| `modules/price-table` | — |
| `modules/product-bundles` | `pnpm bundles:test` |
| `modules/product-costs` | — |
| `modules/product-images` | — |
| `modules/product-insights` | — |
| `modules/product-numbers` | — |
| `modules/product-options` | `pnpm product-options:test` |
| `modules/product-previews` | — |
| `modules/product-sale` | — |
| `modules/push-notifications` | `pnpm push:broadcast:test`، `pnpm push:deals:test`، `pnpm push:many:test` |
| `modules/return-policy` | — |
| `modules/stock-count` | — |
| `modules/stock-table` | — |
| `modules/store-brands` | — |
| `modules/store-collections` | — |
| `modules/store-couriers` | — |
| `modules/store-domains` | `pnpm domains:test` |
| `modules/store-export` | — |
| `modules/store-identity` | `pnpm identity:test` |
| `modules/store-look` | — |
| `modules/store-roles` | — |
| `modules/store-webhooks` | `pnpm features-stopping:test`، `pnpm webhook-send:unit`، `pnpm webhooks:test` |
| `modules/till` | — |
| `modules/web-vitals` | `pnpm web-vitals:test` |
| `notifications` | `pnpm account-protection:test`، `pnpm billing:test`، `pnpm brand-agency:test`، `pnpm cd1:test`، `pnpm cd2:test`، `pnpm config:test`، `pnpm customer-sign-in:browser`، `pnpm customer-sign-in:test`، `pnpm demo:test`، `pnpm digital-products:test`، `pnpm email-dates:unit`، `pnpm everyday:fixes:test`، `pnpm features-stopping:test`، `pnpm first-offer:browser`، `pnpm first-offer:test`، `pnpm four-plans:test`، `pnpm heard-first-day:test`، `pnpm http:mail:test`، `pnpm identity:test`، `pnpm idle-stores:test`، `pnpm light:reads:test`، `pnpm mail:day`، `pnpm mail:probe:test`، `pnpm mail:retry`، `pnpm mail:second`، `pnpm maintenance:test`، `pnpm market:door:browser`، `pnpm marketing:recipient-cap`، `pnpm md3:test`، `pnpm messaging:desk`، `pnpm notification:render`، `pnpm order-limit:test`، `pnpm outbox:whatsapp`، `pnpm pg3:test`، `pnpm phase15:test`، `pnpm phase20b2:test`، `pnpm pickup:test`، `pnpm plan-fit:test`، `pnpm platform-alerts:test`، `pnpm platform-directory:test`، `pnpm pr1:browser`، `pnpm pr1:test`، `pnpm renewal-terms:test`، `pnpm reply-order:test`، `pnpm retention:test`، `pnpm shopper-prices:test`، `pnpm store-look:browser`، `pnpm storefront:config`، `pnpm till-month:test`، `pnpm trial:test`، `pnpm webhooks:test`، `pnpm workersched:test` |
| `services/availability` | `pnpm availability:test`، `pnpm availability:unit` |
| `services/bundles` | `pnpm bundle:unit`، `pnpm bundles:test` |
| `services/delivery` | `pnpm delivery:test`، `pnpm md1:test`، `pnpm merchant-received:test` |
| `services/entitlement` | `pnpm backend:review`، `pnpm backup:offsite:test`، `pnpm billing:test`، `pnpm config:test`، `pnpm features-stopping:test`، `pnpm four-plans:test`، `pnpm market:reels`، `pnpm market:stores`، `pnpm merchant-team:test`، `pnpm order-limit:test`، `pnpm phase16:test`، `pnpm phase17:test`، `pnpm phase20b1:test`، `pnpm plan-fit:test`، `pnpm pos:test`، `pnpm renewal-terms:test`، `pnpm review:fixes`، `pnpm storefront:config`، `pnpm till-month:test`، `pnpm trial:test` |
| `services/export` | `pnpm category-look:test`، `pnpm product-sheet:test`، `pnpm store-export:test`، `pnpm till:test` |
| `services/finance` | `pnpm cd3:test`، `pnpm ledger:rules`، `pnpm merchant-received:test`، `pnpm phase17:test` |
| `services/idle-stores` | `pnpm idle-stores:test` |
| `services/landing` | `pnpm landing-orders:test` |
| `services/message-credit` | `pnpm customer-sign-in:test`، `pnpm message-credit:test`، `pnpm plan-fit:test` |
| `services/orders` | `pnpm order:export`، `pnpm phase20b3:test`، `pnpm phone-codes:test` |
| `services/password-reset` | `pnpm domains:test`، `pnpm pr1:test` |
| `services/phone-codes` | `pnpm customer-sign-in:test`، `pnpm mail:second`، `pnpm market-number:test`، `pnpm message-credit:test`، `pnpm phone-codes:test` |
| `services/plan-fit` | `pnpm plan-fit:test` |
| `services/product-sheet` | `pnpm product-sheet:test`، `pnpm stock-count:test`، `pnpm stock-table:test` |
| `services/returns` | — |
| `services/reviews` | — |
| `services/search` | `pnpm pg6:test`، `pnpm ready:test` |
| `services/soft-delete` | `pnpm everyday:fixes:test`، `pnpm pg2:browser`، `pnpm pg2:test`، `pnpm phase14:test` |
| `services/storage` | `pnpm image:atomic`، `pnpm job-clock:test`، `pnpm market:reels`، `pnpm market:support`، `pnpm s3-timeout:unit` |
| `services/storefront` | `pnpm backend:review`، `pnpm cd1:test`، `pnpm checkout:queue:unit`، `pnpm order-contact:test`، `pnpm phase19b:test`، `pnpm phase19c:test`، `pnpm phase20b1:test`، `pnpm product-options:test` |
| `services/whatsapp` | — |
| `services/work` | `pnpm heavy:work` |

## ٥. فهرس رموز الأخطاء (632)

| الرمز | الحالة | الرسالة | أين يُرمى (تحت `phase1-backend/src`) |
|---|---|---|---|
| `ACCOUNT_ERASED` | 409 | — | http/separation-refusals.ts |
| `ACCOUNT_HAS_NO_PASSWORD` | 409 | لا توجد كلمة مرور لهذا الحساب بعد — عيّن كلمة مرورك الأولى من صفحة حسابك. | services/password.service.ts |
| `ACCOUNT_HAS_PASSWORD` | 409 | هذا الحساب يملك كلمة مرور بالفعل. | auth/auth.service.ts |
| `ADDON_NOT_FOUND` | 422 | إحدى الإضافات ليست من إضافات هذا المنتج. | modules/market-catalog/merchant.service.ts |
| `ADDON_UNAVAILABLE` | 422 | إحدى الإضافات المختارة غير متاحة لهذا المنتج. | modules/market-cart/cart/rules.ts، services/storefront/checkout.ts |
| `ADDRESS_BOOK_FULL` | 422 | — | services/storefront/addresses.ts |
| `ADDRESS_NOT_FOUND` | 404 | العنوان غير موجود. | modules/market-account/account.service.ts، modules/market-cart/checkout/customer.ts، modules/market-wheel/wheel/wins.ts |
| `ADDRESS_REQUIRED` | 422 | اختر العنوان الذي نوصل إليه جائزتك. | modules/market-wheel/wheel/wins.ts |
| `AGENCY_PAPER_ENDED` | 422 | انتهت هذه الورقة. أرسل ورقة سارية. | modules/brand-agency/papers.ts |
| `AGENCY_PAPER_WAITING` | 409 | ورقة هذه العلامة قيد المراجعة بالفعل. | modules/brand-agency/papers.ts |
| `ALREADY_DECIDED` | 409 | هذا الطلب محسوم بالفعل. | services/entitlement/merchants.ts، services/registration.service.ts |
| `ALREADY_ESCALATED` | 409 | المحادثة مرفوعة إلى دعم كودك بالفعل. | modules/messaging/moderation.ts |
| `ALREADY_RATED` | 409 | قيّمت هذه المحادثة من قبل. | modules/messaging/desk.ts |
| `ALREADY_REPORTED` | 409 | أبلغت عن هذه الرسالة من قبل. | modules/messaging/moderation.ts |
| `ALREADY_REVERSED` | 409 | هذا الطلب معكوس مالياً بالفعل. | http/duplicate-refusals.ts، services/finance/ledger.ts |
| `ALT_PHONE_SAME` | 422 | الرقم البديل هو نفس رقم الهاتف — أدخل رقماً آخر أو اتركه فارغاً. | modules/market-account/account.service.ts |
| `ANNOUNCEMENT_TEXT_REQUIRED` | 422 | اكتب نص شريط الإعلان قبل تفعيله. | services/storefront-config.service.ts |
| `API_KEY_LIMIT` | 409 | — | modules/api-keys/service.ts |
| `API_KEY_NOT_FOUND` | 404 | لا يوجد مفتاح فعّال بهذا. | modules/api-keys/service.ts |
| `ARCHIVED_PLAN_NOT_RECOMMENDABLE` | 409 | لا يمكن ترشيح باقة مؤرشفة — أعِد تفعيلها أولاً ثم رشّحه. | services/entitlement/catalog.ts |
| `BANNER_LIMIT_REACHED` | 422 | — | services/store-banner.service.ts |
| `BANNER_NOT_FOUND` | 404 | البنر غير موجود. | modules/market-home/content.service.ts، modules/market-home/home.service.ts |
| `BLOCK_NOT_YOURS` | 403 | الطرف الآخر هو من حظر هذه المحادثة. | modules/messaging/thread.ts |
| `BROADCAST_NOT_FOUND` | 404 | الإعلان غير موجود. | modules/messaging/broadcasts.ts |
| `BULK_LIMIT_EXCEEDED` | 422 | — | services/order-bulk.service.ts |
| `BUNDLE_LIMIT` | 409 | — | modules/product-bundles/service.ts |
| `BUNDLE_PRICE_NOT_LOWER` | 422 | — | modules/product-bundles/service.ts |
| `BUNDLE_PRODUCT_UNAVAILABLE` | 422 | منتج أو أكثر في الحزمة غير متاح في متجرك الآن. | modules/product-bundles/service.ts |
| `CAMPAIGN_DAY_OUTSIDE` | 422 | — | modules/market-campaigns/campaigns/owner.ts |
| `CAMPAIGN_NOT_FOUND` | 404 | الحملة غير موجودة. | modules/market-campaigns/campaigns/owner.ts، modules/market-campaigns/campaigns/pages.ts |
| `CAMPAIGN_SLOTS_OUTSIDE` | 409 | بعض ساعات العروض تقع خارج المدّة الجديدة. احذفها أو عدّل المدّة. | modules/market-campaigns/campaigns/owner.ts |
| `CAMPAIGN_SLUG_TAKEN` | 409 | توجد حملة أخرى بهذا الرابط. | modules/market-campaigns/campaigns/owner.ts |
| `CANNOT_CHANGE_OWN_MEMBERSHIP` | 403 | لا يغيّر الموظّف دوره ولا صلاحيّاته بنفسه — يطلب ذلك من التاجر. | services/staff-delegation.ts |
| `CANNOT_REVOKE_CURRENT_SESSION` | 422 | هذه جلستك الحالية. استخدم «تسجيل الخروج» لإنهائها. | services/session.service.ts |
| `CAPABILITY_NOT_FOUND` | 404 | الميزة المطلوبة غير موجودة. | services/availability/catalogue.ts، services/availability/overrides.ts، services/maintenance.service.ts |
| `CAPABILITY_UNAVAILABLE` | 423 | — | services/availability/resolve.ts |
| `CAPABILITY_UNKNOWN` | 500 | — | services/availability/resolve.ts |
| `CART_ALREADY_CHECKED_OUT` | 409 | — | services/storefront/already-placed.ts |
| `CART_CREATION_FAILED` | 500 | تعذّر إنشاء السلة. حاول مرة أخرى. | services/storefront/cart.ts |
| `CART_EMPTY` | 422 | السلة فارغة. | modules/market-cart/checkout/place.ts، modules/market-cart/checkout/summary.ts، modules/market-partner/partner/links.ts و1 غيرها |
| `CART_FULL` | 422 | السلة ممتلئة. | modules/market-cart/cart/lines.ts |
| `CART_LINE_EXISTS` | 409 | هذا الاختيار موجود في سلتك بالفعل. | modules/market-cart/cart/lines.ts |
| `CART_LINE_NOT_FOUND` | 404 | هذا المنتج لم يعد في سلتك. | modules/market-cart/cart/lines.ts |
| `CART_NOT_READY` | 422 | — | modules/market-partner/partner/links.ts |
| `CART_PRICE_CHANGED` | 422 | تغيّر سعر منتج أو أكثر في سلتك. راجع السعر الجديد ثم أكّد الطلب. | modules/market-cart/checkout/place.ts، services/storefront/agreed-price.ts |
| `CART_VERSION_CONFLICT` | 409 | تغيّرت السلة من نافذة أخرى. حدّث الصفحة ثم أعد المحاولة. | modules/market-cart/checkout/place.ts، services/storefront/checkout.ts |
| `CATEGORY_DEPTH_EXCEEDED` | 422 | فئات السوق مستويان فقط: اختر فئة رئيسيّة. | http/check-refusals.ts، modules/market-home/content.service.ts، services/csv-transfer.service.ts و1 غيرها |
| `CATEGORY_HAS_CHILDREN` | 409 | لا يمكن حذف تصنيف يحتوي على تصنيفات فرعية. احذف الفروع أو انقلها أولاً. | services/soft-delete/fk-violations.ts، services/soft-delete/soft-delete.service.ts |
| `CATEGORY_IN_USE` | 409 | لا يمكن حذف تصنيف ما زالت له منتجات. انقل منتجاته إلى تصنيف آخر أو احذفها أولاً. | services/soft-delete/fk-violations.ts، services/soft-delete/soft-delete.service.ts |
| `CATEGORY_NAME_TAKEN` | 409 | — | services/soft-delete/soft-delete.service.ts |
| `CATEGORY_NOT_FOUND` | 404 | التصنيف غير موجود في سلة المحذوفات. | modules/category-look/service.ts، modules/market-catalog/categories.service.ts، modules/market-catalog/merchant.service.ts و4 غيرها |
| `CODE_EXPIRED` | 410 | انتهت صلاحية الرمز. اطلب رمزاً جديداً. | services/phone-codes/codes.ts |
| `CODE_SPENT` | 422 | الرمز غير صحيح، وانتهت محاولاته. اطلب رمزاً جديداً. | modules/customer-sign-in/service.ts، modules/market-account/recover.ts، services/phone-codes/codes.ts |
| `CODE_TOO_SOON` | 429 | أرسلنا رمزاً قبل قليل. انتظر لحظات ثم اطلب رمزاً جديداً. | services/phone-codes/codes.ts |
| `CODE_WRONG` | 422 | — | services/phone-codes/codes.ts |
| `CODES_NOT_PREORDER` | 422 | منتج الرموز لا يُباع طلباً مسبقاً؛ يُباع بعدد رموزه المتوفّرة. | services/digital-codes.ts |
| `CODES_NOT_SENT` | 409 | لا يُرسل رمز إلى البريد الآن. | modules/customer-sign-in/service.ts |
| `COLLECTION_LIMIT_REACHED` | 409 | — | services/store-collections.service.ts |
| `COLLECTION_NOT_FOUND` | 404 | المجموعة غير موجودة. | modules/market-home/home.service.ts، modules/market-home/lists.service.ts، services/store-collections.service.ts |
| `COLLECTION_PRODUCT_NOT_FOUND` | 422 | أحد المنتجات المختارة ليس من منتجات متجرك أو حُذف. حدّث الصفحة واختر من جديد. | services/store-collections.service.ts |
| `COMMON_PASSWORD` | 400 | هذه من أكثر كلمات المرور استعمالاً، وهي أول ما يُجرَّب. اختر شيئاً لا يخمّنه أحد — عبارة قصيرة تذكرها أنت وحدك تكفي. | auth/password-policy.ts |
| `COMPARE_AT_NOT_ABOVE_PRICE` | 422 | — | modules/market-catalog/merchant.service.ts، services/export/product-details.ts |
| `CONTACT_ALREADY_HANDLED` | 409 | الرسالة غير موجودة أو عولجت مسبقاً. | modules/market-help/help.service.ts |
| `CONVERSATION_BLOCKED` | 403 | هذه المحادثة محظورة، ولا تُرسل فيها رسائل. | modules/messaging/thread.ts |
| `CONVERSATION_NOT_CLOSED` | 409 | تُقيَّم المحادثة بعد إغلاقها. | modules/messaging/desk.ts |
| `CONVERSATION_NOT_FOUND` | 404 | المحادثة غير موجودة. | modules/messaging/access.ts، modules/messaging/moderation.ts، modules/messaging/thread.ts |
| `COUNT_ALREADY_ENDED` | 409 | انتهى هذا الجرد من جهاز آخر. حدّث الشاشة. | modules/stock-count/service.ts |
| `COUNT_ALREADY_OPEN` | 409 | يوجد جرد مفتوح. أكمله أو ألغِه أولاً. | modules/stock-count/service.ts |
| `COUPON_ALREADY_CLAIMED` | 409 | هذا الكوبون في كوبوناتك بالفعل. | modules/market-rewards/rewards/coupons.ts |
| `COUPON_ALREADY_ISSUED` | 409 | وُزّع هذا الكوبون؛ لا تتغيّر قيمته ولا شروطه. أنشئ كوبوناً جديداً. | modules/market-rewards/rewards/owner.ts |
| `COUPON_CODE_TAKEN` | 409 | يوجد كوبون بهذا الرمز. | modules/market-rewards/rewards/owner.ts، services/soft-delete/soft-delete.service.ts |
| `COUPON_COSTS_POINTS` | 409 | هذا الكوبون يُستبدل بالنقاط. | modules/market-rewards/rewards/coupons.ts |
| `COUPON_CUSTOMER_LIMIT_REACHED` | 422 | استعملت هذا الكوبون الحد الأقصى من المرات. | services/coupon.service.ts |
| `COUPON_EXHAUSTED` | 409، 422 | نفدت كمّيّة هذا الكوبون. | modules/market-rewards/rewards/coupons.ts، services/coupon.service.ts |
| `COUPON_EXPIRED` | 422 | هذا الكوبون خارج مدة صلاحيته. | services/coupon.service.ts |
| `COUPON_HELD_BY_SHOPPERS` | 409 | — | modules/market-rewards/rewards/owner.ts |
| `COUPON_INVALID` | 422 | هذا الكوبون غير صالح في هذا المتجر. | services/coupon.service.ts |
| `COUPON_LIMIT_BELOW_ISSUED` | 422 | — | modules/market-rewards/rewards/owner.ts |
| `COUPON_MIN_SUBTOTAL_NOT_MET` | 422 | قيمة السلة أقل من الحد الأدنى لهذا الكوبون. | services/coupon.service.ts |
| `COUPON_NOT_FOR_YOU` | 422 | هذا الكوبون مخصّص لمجموعة زبائن لست منها. | services/coupon.service.ts |
| `COUPON_NOT_FOUND` | 404 | الكوبون غير موجود. | modules/market-rewards/rewards/coupons.ts، modules/market-rewards/rewards/owner.ts |
| `COUPON_NOT_OFFERED` | 409 | هذا الكوبون غير متاح الآن. | modules/market-rewards/rewards/coupons.ts |
| `CSRF_ORIGIN_DENIED` | 403 | رُفض الطلب لأنه لم يصدر من صفحة المتجر نفسه. حدّث الصفحة ثم أعد المحاولة. | http/shared.ts |
| `CSV_EMPTY` | 422 | الملف فارغ. | services/csv-transfer.service.ts |
| `CSV_FILE_REQUIRED` | 422 | أرفق ملف المنتجات. | http/routes/catalog.ts |
| `CSV_INVALID_ENCODING` | 422 | حروف الملف غير مقروءة. افتحه في Excel واحفظه بصيغة xlsx، ثم أعِد المحاولة. | services/product-sheet/read.ts |
| `CSV_PARSE_ERROR` | 422 | تعذر قراءة الملف: علامة اقتباس مفتوحة لم تُغلق. احفظه من Excel بصيغة xlsx، ثم أعِد المحاولة. | services/product-sheet/read.ts |
| `CSV_TOO_LARGE` | 422 | — | services/csv-transfer.service.ts |
| `CSV_VALIDATION_FAILED` | 422 | لم يدخل من الملف شيء. أصلِح الأسطر المعلّمة، ثم أعِد المحاولة. | http/routes/catalog.ts، modules/store-export/routes.ts |
| `CUSTOMER_ACCOUNT_EXISTS` | 409 | هذا الرقم مسجّل لدينا — سجّل الدخول لإتمام الطلب. | services/guest-checkout.service.ts |
| `CUSTOMER_DISABLED` | 403 | تعذر إتمام الطلب بهذا الرقم — تواصل مع المتجر. | modules/manual-orders/service.ts، modules/market-cart/checkout/customer.ts، services/guest-checkout.service.ts |
| `CUSTOMER_GROUP_IN_USE` | 409 | كوبون مخصّص لهذه المجموعة. افتحه لكل الزبائن أو احذفه أوّلاً. | modules/customer-groups/service.ts |
| `CUSTOMER_GROUP_LIMIT` | 409 | — | modules/customer-groups/service.ts |
| `CUSTOMER_GROUP_NAME_TAKEN` | 409 | توجد مجموعة بهذا الاسم في متجرك. | modules/customer-groups/service.ts |
| `CUSTOMER_HAS_NO_ACCOUNT` | 409 | ليس لصاحب هذا الطلب حساب يقرأ به رسالة هنا. اتّصل به على رقمه. | modules/messaging/open.ts |
| `CUSTOMER_IDENTITY_NOT_FOUND` | 404 | لا زبون بهذا الرقم الداخليّ. | modules/platform-customers/service.ts |
| `CUSTOMER_OF_THE_MARKET` | 409 | — | modules/customer-erasure/erase.ts |
| `CUSTOMER_PHONE_TAKEN` | 409 | — | services/manual-provisioning.service.ts |
| `CUSTOMER_PHONE_UNVERIFIED` | 409 | هذا الرقم اشترى من هنا سابقاً. ادخل برمز يصل إليه، وتجد طلباتك. | auth/customer-phone-holder.ts |
| `CUSTOMER_SESSION_REQUIRED` | 401 | سجّل الدخول لمتابعة هذه الخطوة. | http/shared.ts |
| `DATA_CELL_NOT_ACTIVE` | 409 | — | http/separation-refusals.ts |
| `DAY_CHANGED` | 409 | وصلت بيعات أو إرجاعات بعد أن قارنت، أو أُغلق اليوم من نافذة أخرى. قارن من جديد. | modules/till/days.ts |
| `DEAL_CHANGED` | 409 | تغيّر هذا العرض للتوّ — حدّث القائمة. | modules/market-campaigns/campaigns/deals.ts |
| `DEAL_EXISTS` | 409 | هذا المنتج مقترح في هذه الساعة بالفعل. | modules/market-campaigns/campaigns/deals.ts |
| `DEAL_NOT_FOUND` | 404 | العرض غير موجود. | modules/market-campaigns/campaigns/deals.ts |
| `DEAL_PERCENT_TOO_LOW` | 422 | — | modules/market-campaigns/campaigns/deals.ts |
| `DEAL_REJECTION_NOTE_REQUIRED` | 422 | اكتب سبب الرفض — يراه المتجر. | modules/market-campaigns/campaigns/deals.ts |
| `DEAL_WITHDRAWN` | 409 | سحب المتجر هذا العرض. | modules/market-campaigns/campaigns/deals.ts |
| `DEFAULT_PLAN_MISSING` | 500 | لا توجد باقة افتراضيّة. راجع فريق المنصّة. | services/entitlement/subscribe.ts |
| `DEFAULT_PLAN_PROTECTED` | 409 | لا يمكن أرشفة الباقة الافتراضية — تُسند تلقائياً لكل تاجر جديد عند التسجيل. | services/entitlement/catalog.ts |
| `DEFAULT_VARIANT_PROTECTED` | 409 | الخيار الأساسي للمنتج لا يُحذف. | services/product-catalog.service.ts |
| `DELEGATION_EXCEEDS_OWN` | 403 | لا يمنح الموظّف صلاحيّة لا يملكها هو. | services/staff-delegation.ts |
| `DELIVERY_NOT_APPLICABLE` | 422 | الطلب لم يصل مرحلة التسليم للناقل بعد. | services/delivery/handover.ts |
| `DELIVERY_RATE_TOO_HIGH` | 422 | — | services/delivery-rates.service.ts |
| `DELIVERY_STAGE_HIDDEN` | 409 | هذه المرحلة مخفيّة في إعدادات الشحن لمتجرك؛ أظهرها أوّلاً لاستعمالها. | modules/delivery-stages/service.ts |
| `DELIVERY_STAGE_NOT_APPLICABLE` | 409 | مرحلة التوصيل تُحدَّث للطلبات قيد التجهيز أو في الطريق فقط. | modules/market-orders/after-sales/store.ts |
| `DELIVERY_UNAVAILABLE_FOR_GOVERNORATE` | 422 | — | services/storefront/addresses.ts |
| `DEMO_NOT_SEEDED` | 404 | لم تُبذر بيانات النسخة التجريبية بعد. | auth/demo-guest.ts |
| `DEMO_READ_ONLY` | 403 | — | demo/demo-mode.ts |
| `DEMO_REGISTRATION_DISABLED` | 403 | — | demo/demo-mode.ts |
| `DEVICE_REVOKED` | 403 | هذا الجهاز أُلغي ربطه. اربط جهازاً جديداً من إعدادات المتجر. | modules/till/returns.ts، services/pos.service.ts |
| `DIGITAL_CODE_NOT_FOUND` | 404 | الرمز غير موجود أو بيع. | modules/digital-products/service.ts |
| `DIGITAL_CODE_PROMISED` | 409 | هذا الرمز محجوز لطلب ينتظر التسليم؛ أضف رمزاً بديلاً قبل حذفه. | modules/digital-products/service.ts |
| `DIGITAL_CODES_CLOSED` | 409 | بيع الرموز الرقميّة غير متاح حالياً. | services/digital-codes.ts |
| `DIGITAL_PRODUCT_HAS_OPTIONS` | 422 | المنتج الرقميّ بخيار واحد؛ احذف الخيارات الأخرى أولاً. | modules/digital-products/service.ts، services/digital-codes.ts، services/export/product-details.ts |
| `DISTRICT_NOT_IN_GOVERNORATE` | 422 | المنطقة المختارة ليست ضمن هذه المحافظة. | modules/market-account/account.service.ts، modules/market-stores/profile.service.ts |
| `DOMAIN_EXISTS` | 409 | لمتجرك دومين — احذفه أوّلاً لتضع غيره. | modules/store-domains/service.ts |
| `DOMAIN_INVALID` | 422 | — | modules/store-domains/service.ts |
| `DOMAIN_NOT_FOUND` | 404 | لا دومين مربوطاً بمتجرك. | modules/store-domains/service.ts |
| `DOMAIN_PROVIDER_UNAVAILABLE` | 502 | تعذّر فكّ الدومين لدى مزوّد الشهادات الآن — بقي الدومين مربوطاً. جرّب بعد قليل. | modules/store-domains/service.ts |
| `DOMAINS_NOT_CONFIGURED` | 503 | ربط الدومينات غير مفعّل على المنصّة بعد. | modules/store-domains/service.ts |
| `DUPLICATE_CATEGORY` | 409 | يوجد تصنيف بهذا الاسم في المتجر. | http/duplicate-refusals.ts، services/product-catalog.service.ts |
| `DUPLICATE_COMBINATION` | 422 | التركيبة نفسها مكتوبة أكثر من مرة. | modules/product-options/service.ts |
| `DUPLICATE_COUPON_CODE` | 409 | يوجد كوبون بهذا الرمز في المتجر. | http/duplicate-refusals.ts، services/coupon-admin.service.ts |
| `DUPLICATE_CUSTOMER_PHONE` | 409 | هذا الرقم يطلب من هذا المتجر عبر السوق — سجّل الدخول من السوق برقمك لتجد طلباتك. | auth/customer-phone-holder.ts، http/duplicate-refusals.ts |
| `DUPLICATE_MERCHANT_PHONE` | 409 | رقم الهاتف مسجَّل لحساب تاجر آخر على المنصة. | auth/auth.service.ts، http/duplicate-refusals.ts |
| `DUPLICATE_OVERRIDE` | 422 | كل رمز صلاحية يظهر مرة واحدة على الأكثر. | services/platform-staff.service.ts، services/staff.service.ts |
| `DUPLICATE_PLAN_CODE` | 409 | رمز الباقة مستخدم بالفعل لباقة أخرى. | services/entitlement/catalog.ts |
| `DUPLICATE_SKU_EXHAUSTED` | 409 | تعذر وضع رمز جديد للنسخة — عدّل رمز المنتج الأصلي ثم أعِد المحاولة. | services/product-copy.service.ts |
| `DUPLICATE_SKU_IN_RESTORE` | 422 | — | services/soft-delete/soft-delete.service.ts |
| `DUPLICATE_STORE_SLUG` | 409 | رابط المتجر مستخدم بالفعل. | http/duplicate-refusals.ts، services/merchant-store.service.ts، services/registration.service.ts |
| `DUPLICATE_UPGRADE_REQUEST` | 409 | لديك طلب ترقية قيد المراجعة بالفعل — يُحسم أولاً ثم يمكن إرسال طلب جديد. | http/duplicate-refusals.ts، services/entitlement/merchants.ts |
| `DUPLICATE_VARIANT` | 422 | ذُكر الخيار نفسه أكثر من مرّة. | modules/price-table/service.ts، modules/product-costs/service.ts |
| `DUPLICATE_VARIANT_SKU` | 409 | يوجد خيار بهذا الرمز في المتجر. | http/duplicate-refusals.ts، services/product-catalog.service.ts |
| `EMAIL_CHANGE_LINK_INVALID` | 400 | الرابط غير صالح أو انتهى. اطلب تغيير البريد من جديد من صفحة حسابك. | services/email-change.service.ts |
| `EMAIL_CHANGE_NEEDS_MAIL` | 409 | تغيير البريد يحتاج رسالتي تأكيد، وإرسال البريد غير مفعّل على المنصة الآن. | services/email-change.service.ts |
| `EMAIL_CONFIRM_LINK_INVALID` | 400 | رابط التأكيد غير صالح أو انتهى — اطلب رابطاً جديداً من صفحة حسابك. | modules/market-account/password-auth.ts |
| `EMAIL_NOT_CONFIRMED` | 403 | — | modules/customer-sign-in/service.ts |
| `EMAIL_RESERVED_FOR_MERCHANT` | 409 | — | auth/auth.service.ts |
| `EMAIL_RESERVED_FOR_PLATFORM_OWNER` | 409 | — | auth/auth.service.ts، http/duplicate-refusals.ts، http/errors.ts و2 غيرها |
| `EMAIL_TAKEN` | 409 | هذا البريد مستخدم لحساب آخر في هذا المتجر — اتركه فارغاً أو سجّل الدخول. | services/guest-checkout.service.ts |
| `EMAIL_UNCHANGED` | 422 | هذا هو بريدك الحالي. اكتب البريد الجديد الذي تريد الدخول به. | services/owner-account.service.ts |
| `EMPTY_MEMBERSHIP_UPDATE` | 400 | roleCode أو isActive مطلوب. | services/platform-staff.service.ts، services/staff.service.ts |
| `ESCALATION_RESOLVED` | 409 | أُنهيت متابعة الدعم لهذه المحادثة. | modules/messaging/moderation.ts |
| `EXCHANGE_STOCK_SHORT` | 422 | لا يكفي المخزون لإرسال البديل الآن. | services/returns/exchange.ts |
| `FAULT_ANNOUNCED` | 409 | أُعلن هذا العطل للتجار من قبل. | modules/platform-monitoring/status.ts |
| `FAULT_OVER` | 409 | انتهى هذا العطل قبل أن يُعلن. | modules/platform-monitoring/status.ts |
| `FAVOURITES_FULL` | 409 | — | modules/market-help/favourites.service.ts |
| `FEEDBACK_TOO_SOON` | 429 | شكراً لك، وصلنا تقييمك مؤخّراً. يمكنك التقييم مجدّداً بعد أسبوع. | modules/market-help/help.service.ts |
| `FLAG_NOT_FOUND` | 404 | العلم المطلوب غير موجود. | services/feature-flags.service.ts |
| `FLAG_RULE_NOT_FOUND` | 404 | القاعدة المطلوبة غير موجودة. | services/feature-flags.service.ts |
| `GUEST_CHECKOUT_DISABLED` | 422 | هذا المتجر يطلب تسجيل الدخول لإتمام الطلب. | services/guest-checkout.service.ts |
| `HANDOVER_ALREADY_USED` | 409 | استُخدم رمز الاستلام لهذا الطلب. | modules/market-orders/after-sales/store.ts |
| `HANDOVER_CODE_WRONG` | 422 | — | modules/market-orders/after-sales/store.ts |
| `HANDOVER_LOCKED` | 429 | أُدخل رمز خاطئ مرّات كثيرة. أكمل الطلب من قائمة الحالات. | modules/market-orders/after-sales/store.ts |
| `HANDOVER_NOT_APPLICABLE` | 409 | — | modules/market-orders/after-sales/store.ts |
| `HANDOVER_NOT_AVAILABLE` | 409 | هذا الطلب بلا رمز استلام. أكمله من قائمة الحالات. | modules/market-orders/after-sales/store.ts |
| `HELP_ARTICLE_NOT_FOUND` | 404 | السؤال غير موجود. | modules/market-help/help.service.ts |
| `HELP_SECTION_EXISTS` | 409 | يوجد قسم آخر بهذا الرابط. | modules/market-help/help.service.ts |
| `HELP_SECTION_NOT_EMPTY` | 409 | انقل أسئلة القسم أو احذفها أولاً. | modules/market-help/help.service.ts |
| `HELP_SECTION_NOT_FOUND` | 404، 422 | القسم غير موجود. | modules/market-help/help.service.ts |
| `IDEMPOTENCY_KEY_REUSED` | 409 | استُعمل مفتاح هذا الطلب لطلب مختلف. | modules/manual-orders/service.ts، modules/market-cart/checkout/place.ts، services/storefront/already-placed.ts |
| `IDENTITY_ALREADY_VERIFIED` | 409 | المتجر موثَّق بالفعل. | modules/store-identity/service.ts |
| `IDENTITY_BOUNDARY_DENIED` | 403 | — | auth/identity.ts، auth/merchant-context.ts، auth/platform-permissions.ts و1 غيرها |
| `IDENTITY_REQUEST_PENDING` | 409 | طلبك قيد المراجعة بالفعل. | modules/store-identity/service.ts |
| `IDENTITY_UNREADABLE` | 422 | الكلام لا يُقرأ على هذا اللون. عدّله قبل النشر. | modules/platform-identity/service.ts |
| `IDENTITY_VERSION_CONFLICT` | 409 | نُشرت هوية أحدث للتوّ، أعد التحميل | modules/platform-identity/service.ts |
| `IDENTITY_VERSION_NOT_FOUND` | 404 | هذه النسخة غير موجودة | modules/platform-identity/service.ts |
| `IMAGE_NOT_FOUND` | 404 | تعذّرت قراءة صورة المنتج. | services/storage/bucket.ts |
| `IMAGE_PROCESSING_UNAVAILABLE` | 503 | تعذّرت معالجة الصور الآن. حاول بعد قليل. | services/image-engine.ts |
| `IMAGE_REQUIRED` | 422 | أرفق صورة واضحة للوثيقة. | modules/brand-agency/papers.ts، modules/category-look/routes.ts، modules/market-support/tickets.service.ts و4 غيرها |
| `IMAGE_STORAGE_NOT_CONFIGURED` | 503 | تخزين الصور غير مفعّل على المنصّة بعد. | services/storage/bucket.ts |
| `IMAGE_TYPE_NOT_ALLOWED` | 422 | الصورة يجب أن تكون JPG أو PNG أو WebP. | modules/market-visual/routes.ts |
| `IMAGE_UNREADABLE` | 422 | تعذّرت قراءة الصورة. جرّب صورة JPG أو PNG أو WebP. | services/image-embedding.ts |
| `INCIDENT_NOT_FOUND` | 404 | لا حادث بهذا الرقم. | services/incidents.service.ts |
| `INCIDENT_RESOLVED` | 409 | الحادث حُلّ — افتح حادثاً جديداً إن عاد. | services/incidents.service.ts |
| `INCIDENT_SUBJECT_REQUIRED` | 422 | الحادث الذي يوقف يحتاج اسم ما يوقفه: اختر خدمة أو ميزة. | services/incidents.service.ts |
| `INSTALMENT_AMOUNT_CHANGED` | 422 | تغيّر مبلغ الطلب منذ اخترت التقسيط — اختر المدّة من جديد. | modules/market-cart/checkout/place.ts، modules/market-payments/payments/instalments.ts |
| `INSTALMENT_CODE_LOCKED` | 429 | محاولات كثيرة — اطلب رمزاً جديداً. | modules/market-payments/payments/instalments.ts |
| `INSTALMENT_CODE_WRONG` | 422 | الرمز غير صحيح. | modules/market-payments/payments/instalments.ts |
| `INSTALMENT_LENDER_UNKNOWN` | 422 | جهة التقسيط غير متاحة. | modules/market-payments/payments/instalments.ts |
| `INSTALMENT_NOT_ELIGIBLE` | 422 | — | modules/market-payments/payments/instalments.ts |
| `INSTALMENT_PLAN_EXPIRED` | 422 | انتهت مهلة الرمز — اطلبه من جديد. | modules/market-payments/payments/instalments.ts |
| `INSTALMENT_PLAN_REQUIRED` | 422 | اختر جهة التقسيط والمدّة أوّلاً. | modules/market-payments/payments/instalments.ts |
| `INSTALMENT_TERM_INVALID` | 422 | — | modules/market-payments/payments/instalments.ts |
| `INSUFFICIENT_AVAILABLE_STOCK` | 422 | الرموز المتوفّرة أقلّ من المطلوب؛ أضف رموزاً ثمّ أكمل الطلب. | modules/market-cart/cart/rules.ts، services/digital-delivery.ts، services/return-inspection.service.ts و2 غيرها |
| `INSUFFICIENT_LOYALTY_POINTS` | 422 | — | services/loyalty.service.ts |
| `INTERNAL_ERROR` | 500 | حدث خطأ غير متوقع عندنا. حاول مرة أخرى بعد قليل. | http/errors.ts، services/order-bulk.service.ts |
| `INVALID_ABANDONED_CART_WINDOW` | 422 | — | services/abandoned-cart.service.ts |
| `INVALID_ADDRESS` | 400 | اختر عنواناً محفوظاً أو اكتب عنوان التوصيل. | services/storefront/addresses.ts، services/storefront/pickup.ts، services/storefront/shared.ts |
| `INVALID_AVATAR_IMAGE` | 422 | اختر صورة PNG أو JPEG أو WebP. | modules/market-account/account.service.ts |
| `INVALID_BANNER_IMAGE` | 422 | صورة البنر مطلوبة. | modules/market-home/content.service.ts، services/store-banner.service.ts |
| `INVALID_BANNER_LINK` | 422 | رابط الشريحة يجب أن يبدأ بـ http:// أو https:// | services/store-banner.service.ts |
| `INVALID_BANNER_ORDER` | 422 | ترتيب الشريحة يجب أن يكون رقماً صحيحاً موجباً. | services/store-banner.service.ts |
| `INVALID_BULK_SELECTION` | 422 | expectedVersion يجب أن يكون رقماً صحيحاً موجباً. | services/order-bulk.service.ts |
| `INVALID_BUSINESS_NAME` | 400 | اسم النشاط حرفان على الأقل. | auth/auth.service.ts، modules/merchant-profile/service.ts، services/manual-provisioning.service.ts و1 غيرها |
| `INVALID_CANCELLATION_REASON` | 400 | السبب نص غير فارغ. | services/order-self-cancel.service.ts |
| `INVALID_CART_QUANTITY` | 422 | — | modules/market-cart/cart/rules.ts، services/storefront/cart.ts، services/storefront/shared.ts |
| `INVALID_CART_VERSION` | 400 | نسخة السلة غير صالحة. حدّث الصفحة ثم أعد المحاولة. | services/storefront/shared.ts |
| `INVALID_CATEGORY_PARENT` | 422 | التصنيف الأب المحدد غير صالح. | http/check-refusals.ts، modules/market-home/content.service.ts، services/product-catalog.service.ts |
| `INVALID_COD_BATCH` | 422 | — | services/delivery/reconciliation.ts |
| `INVALID_COUPON_CODE` | 400 | رمز الكوبون مطلوب. | services/coupon.service.ts |
| `INVALID_CURSOR` | 400 | مؤشر الصفحة غير صالح — أعِد فتح القائمة من بدايتها. | modules/market-catalog/products.service.ts، modules/market-stores/directory.service.ts، modules/messaging/desk-order.ts و2 غيرها |
| `INVALID_CUSTOMER_CREDENTIALS` | 401 | البريد أو كلمة المرور غير صحيحة. | auth/auth.service.ts، modules/customer-sign-in/service.ts |
| `INVALID_CUSTOMER_GROUP` | 422 | المجموعة المطلوبة غير صالحة. | services/customer-directory.service.ts |
| `INVALID_CUSTOMER_SEARCH` | 422 | اكتب 3 أرقام على الأقلّ أو الرقم الداخليّ. | modules/platform-customers/service.ts |
| `INVALID_CUSTOMER_SEGMENT` | 422 | segment يجب أن يكون new أو active أو at_risk أو inactive أو prospect. | services/customer-directory.service.ts |
| `INVALID_DATE_FILTER` | 400 | التاريخان بصيغة صحيحة (ISO). | services/analytics.service.ts، services/finance/reports.ts، services/finance/settlements.ts و3 غيرها |
| `INVALID_DELIVERY_FIELD` | 422 | لا شيء لتحديثه: أرسل اسم المندوب أو رقم الشحنة. | services/delivery/fields.ts، services/delivery/handover.ts |
| `INVALID_DELIVERY_WINDOW` | 422 | تاريخ البداية قبل تاريخ النهاية. | services/delivery/fields.ts |
| `INVALID_DEVICE_LABEL` | 422 | اسم الجهاز يجب أن يتكون من حرفين إلى ستين حرفاً — مثل «كاشير 1». | services/pos-devices.service.ts |
| `INVALID_DISPLAY_NAME` | 400 | اسم العرض حرفان على الأقل. | auth/auth.service.ts، services/merchant-team.service.ts، services/platform-staff.service.ts و1 غيرها |
| `INVALID_EMAIL` | 400 | البريد مطلوب. | auth/identity.ts |
| `INVALID_ENTITY_ID` | 400 | رقم العنصر غير صحيح. | services/soft-delete/audit-log.service.ts |
| `INVALID_FLAG_CODE` | 422 | رمز الميزة: حروف إنجليزية صغيرة وأرقام ونقاط وشرطات سفليّة، حتى 60 حرفاً. | services/feature-flags.service.ts |
| `INVALID_FLAG_DEFAULT` | 422 | enabledDefault يجب أن يكون true أو false. | services/feature-flags.service.ts |
| `INVALID_FLAG_DESCRIPTION` | 422 | وصف الميزة حتى 300 حرف. | services/feature-flags.service.ts |
| `INVALID_FLAG_RULE` | 422 | enabled يجب أن يكون true أو false. | http/routes/platform-services.ts، services/feature-flags.service.ts |
| `INVALID_FULFILMENT` | 422 | طريقة الاستلام غير معروفة. | services/storefront/checkout.ts |
| `INVALID_FULL_NAME` | 400، 422 | اكتب اسمك الكامل. | auth/auth.service.ts، services/guest-checkout.service.ts، services/manual-provisioning.service.ts |
| `INVALID_HOST` | 400 | host مطلوب. | services/store-host.service.ts |
| `INVALID_IDEMPOTENCY_KEY` | 400 | مفتاح الطلب (Idempotency-Key) بين 16 و200 حرف. | services/storefront/shared.ts |
| `INVALID_IDENTIFIER` | 400 | أحد الأرقام في الطلب غير صحيح. | http/malformed-identifier.ts |
| `INVALID_IMAGE` | 422 | تعذّرت قراءة الصورة. جرّب صورةً أخرى. | services/image-variants.service.ts |
| `INVALID_INBOX_KEY` | 422 | إشعار غير معروف. | modules/market-help/inbox.service.ts |
| `INVALID_INCIDENT` | 422 | «يؤثّر في» قائمة رموز خدمات أو ميزات. | services/incidents.service.ts |
| `INVALID_INPUT` | 422 | approve يجب أن يكون true أو false. | modules/platform-brands/service.ts، modules/store-brands/service.ts، services/abandoned-cart.service.ts و20 غيرها |
| `INVALID_INSPECTION_SPLIT` | 422 | — | services/return-inspection.service.ts |
| `INVALID_JSON_BODY` | 400 | البيانات المرسلة غير مقروءة. | http/caller-errors.ts |
| `INVALID_LIMIT` | 400 | — | services/list-page.ts |
| `INVALID_LOYALTY_POINTS` | 422 | عدد النقاط يجب أن يكون رقماً صحيحاً موجباً. | services/loyalty.service.ts، services/storefront/loyalty-request.ts |
| `INVALID_LOYALTY_RATES` | 422 | — | services/loyalty.service.ts |
| `INVALID_MAINTENANCE_WINDOW` | 422 | «يؤثّر في» قائمة رموز خدمات أو ميزات. | services/maintenance.service.ts |
| `INVALID_MERCHANT_CREDENTIALS` | 401 | بيانات الدخول غير صحيحة. تحقق من البريد أو رقم الهاتف وكلمة المرور. | auth/auth.service.ts |
| `INVALID_MERCHANT_IDENTIFIER` | 400 | أدخل بريداً إلكترونياً صحيحاً أو رقم هاتف عراقي يبدأ بـ 07. | auth/auth.service.ts |
| `INVALID_MERCHANT_PHONE` | 422 | رقم الهاتف يجب أن يكون رقم موبايل عراقياً بصيغة 07XXXXXXXXX أو ‎+9647XXXXXXXXX. | auth/contact-normalize.ts |
| `INVALID_META_KEY` | 422 | هذا ليس مفتاحاً من Meta. انسخه كاملاً من هناك. | modules/meta-purchases/service.ts |
| `INVALID_META_TEST_CODE` | 422 | رمز التجربة أحرف إنجليزية وأرقام فقط، بلا مسافات. | modules/meta-purchases/service.ts |
| `INVALID_MONTH` | 400 | اكتب الشهر بصيغة YYYY-MM. | services/merchant-monthly-report.service.ts |
| `INVALID_ORDER_FILTER` | 422 | — | services/orders/list-filters.ts |
| `INVALID_ORDER_NOTE` | 400، 422 | الملاحظة حتى 1000 حرف. | services/order-lifecycle.service.ts، services/order-notes.service.ts، services/storefront/checkout.ts |
| `INVALID_ORDER_STATUS` | 422 | الحالة المطلوبة غير مدعومة. | services/order-bulk.service.ts، services/order-lifecycle.service.ts |
| `INVALID_ORDER_STATUS_FILTER` | 422 | حالة الطلب غير معروفة. | services/orders/status-filter.ts |
| `INVALID_ORDER_TAG_FILTER` | 422 | طول الوسم يجب ألا يتجاوز 24 حرفاً. | services/order-lifecycle.service.ts |
| `INVALID_ORDER_TAGS` | 422 | الوسوم يجب أن تكون قائمة نصية. | services/order-notes.service.ts |
| `INVALID_ORDER_TRANSITION` | 422 | — | services/order-lifecycle.service.ts |
| `INVALID_ORDER_VERSION` | 400 | نسخة الطلب غير صالحة. حدّث الصفحة ثم أعد المحاولة. | services/delivery/handover.ts، services/order-lifecycle.service.ts |
| `INVALID_OVERRIDE_EFFECT` | 422 | أثر التجاوز يجب أن يكون allow أو deny. | services/platform-staff.service.ts، services/staff.service.ts |
| `INVALID_OVERRIDE_REASON` | 422 | السبب بين 3 و300 حرفاً — سيقرؤه من يرفع التجاوز بعد شهور. | services/availability/overrides.ts |
| `INVALID_OVERRIDE_SCOPE` | 422 | الجهة: platform أو merchant أو store. | services/availability/overrides.ts |
| `INVALID_OVERRIDE_STATE` | 422 | — | services/availability/overrides.ts |
| `INVALID_OVERRIDE_SUBJECT` | 422 | الاستثناء على خدمة أو على ميزة — واحدة منهما. | services/availability/overrides.ts |
| `INVALID_OVERRIDE_WINDOW` | 422 | نهاية التجاوز بعد بدايته. | services/availability/overrides.ts |
| `INVALID_OVERRIDES` | 400 | overrides يجب أن تكون مصفوفة بعنصر واحد على الأكثر لكل رمز صلاحية. | services/platform-staff.service.ts، services/staff.service.ts |
| `INVALID_OWNER_NAME` | 422 | الاسم الشخصي يجب أن يتكون من حرفين على الأقل. | auth/contact-normalize.ts |
| `INVALID_PASSWORD` | 422 | كلمة المرور الحالية غير صحيحة. | services/own-password.ts، services/owner-account.service.ts، services/password.service.ts |
| `INVALID_PAYMENT_DATE` | 422 | تاريخ الدفعة اليوم أو قبله. | services/finance/merchant-payments.ts |
| `INVALID_PERMISSION_CODE` | 422 | رمز الصلاحية ليس ضمن مصفوفة صلاحيات المنصة المعتمدة. | auth/platform-permissions.ts، auth/staff-permissions.ts |
| `INVALID_PHONE` | 400، 422 | اكتب الرقم بصيغة 07XXXXXXXXX أو ‎+9647XXXXXXXXX. | auth/contact-normalize.ts، modules/customer-reliability/routes.ts، modules/market-account/account.service.ts و2 غيرها |
| `INVALID_PIXEL_FORMAT` | 422 | — | services/marketing-settings.service.ts |
| `INVALID_PLATFORM_CONTACT_PHONE` | 422 | — | services/platform-contact.service.ts |
| `INVALID_PLATFORM_LOGO` | 422 | ارفع ملف شعار حجمه 2 ميغابايت أو أقل. | modules/platform-identity/pictures.ts |
| `INVALID_PLATFORM_OWNER_CREDENTIALS` | 401 | بيانات الدخول غير صحيحة. | auth/auth.service.ts |
| `INVALID_PLATFORM_STAFF_CREDENTIALS` | 401 | بيانات الدخول غير صحيحة. تحقق من البريد وكلمة المرور. | services/platform-staff.service.ts |
| `INVALID_PLATFORM_STAFF_ROLE` | 422 | أدوار طاقم المنصة هي: مشرف تسجيلات، محاسب، مشرف عام فقط. | auth/platform-permissions.ts |
| `INVALID_PRESCRIPTION_DECISION` | 422 | القرار: قبول أو رفض. | services/prescription.service.ts |
| `INVALID_PRESCRIPTION_IMAGE` | 422 | أرفق صورة الوصفة. | http/errors.ts، services/prescription.service.ts، services/storage/validate.ts |
| `INVALID_PRINT_SELECTION` | 400 | اختر طلباً واحداً على الأقل للطباعة. | services/order-print.service.ts |
| `INVALID_PRODUCT` | 400 | اختر المنتج. | services/storefront/cart.ts |
| `INVALID_PRODUCT_ATTRIBUTES` | 422 | خصائص المنتج غير صالحة: كل مجموعة تحتاج اسماً وصفاً واحداً على الأقل (مفتاح وقيمة). | services/product-fields.ts |
| `INVALID_PRODUCT_FILTER` | 400 | قائمة المنتجات المطلوبة غير صالحة. | modules/product-numbers/service.ts، services/storefront/catalog.ts |
| `INVALID_PRODUCT_IMAGE` | 422 | أبعاد الصورة أكبر من المسموح (100 ميغابكسل). صغّرها ثم أعد رفعها. | http/errors.ts، http/routes/catalog.ts، services/image-variants.service.ts و1 غيرها |
| `INVALID_PRODUCT_SORT` | 422 | الترتيب: الأحدث أو الأكثر مبيعاً أو الأعلى تقييماً. | services/storefront/rails.ts |
| `INVALID_RECOVERY_COUPON` | 422 | كوبون الاسترجاع غير صالح. | services/abandoned-cart.service.ts |
| `INVALID_RESET_TOKEN` | 422 | هذا الرابط لم يعد صالحاً. اطلب رابطاً جديداً لاستعادة كلمة المرور. | services/password-reset/consume.ts |
| `INVALID_RETURN_KIND` | 422 | اختر «استبدال» أو «استرداد». | services/return-request.service.ts |
| `INVALID_RETURN_REASON` | 422 | السبب يتجاوز 1000 حرف. | services/orders/return-reason.ts، services/return-request.service.ts |
| `INVALID_REVIEW_BODY` | 422 | نص المراجعة يتجاوز 2000 حرف. | services/product-review.service.ts |
| `INVALID_REVIEW_RATING` | 422 | التقييم يجب أن يكون رقماً من 1 إلى 5. | services/product-review.service.ts |
| `INVALID_SEARCH_QUERY` | 422 | أدخل حرفين على الأقل للبحث. | services/merchant-search.service.ts، services/storefront/catalog.ts |
| `INVALID_SECOND_FACTOR` | 401 | الرمز غير صحيح أو مستعمل مسبقاً. | services/account-totp.ts، services/platform-staff.service.ts |
| `INVALID_SECOND_PHONE` | 422 | — | services/storefront/order-terms.ts |
| `INVALID_SERIES_INTERVAL` | 422 | الفترة: يوم أو أسبوع أو شهر. | services/analytics.service.ts |
| `INVALID_SERVICE_DESCRIPTION` | 422 | وصف الخدمة حتى 300 حرف. | services/availability/catalogue.ts |
| `INVALID_SERVICE_NAME` | 422 | اسم الخدمة بين حرفٍ و80 حرفاً. | services/availability/catalogue.ts |
| `INVALID_SERVICE_STATE` | 422 | — | services/availability/catalogue.ts |
| `INVALID_SESSION` | 401 | حساب المالك لم يعد موجوداً. | auth/identity.ts، services/store-verification.service.ts |
| `INVALID_SETTING_VALUE` | 422 | — | services/config.service.ts |
| `INVALID_SHOPPER_CREDENTIALS` | 401 | رقم الهاتف أو كلمة المرور غير صحيحة. | modules/market-account/password-auth.ts |
| `INVALID_STAFF_CREDENTIALS` | 401 | بيانات الدخول غير صحيحة. | auth/auth.service.ts |
| `INVALID_STAFF_ROLE` | 422 | الأدوار المتاحة: مدير متجر أو موظف متجر. | auth/staff-permissions.ts |
| `INVALID_STORE_IDENTIFIER` | 400 | رابط المتجر مطلوب. | services/store-bootstrap.service.ts |
| `INVALID_STORE_NAME` | 422 | اسم المتجر يجب أن يتكون من حرفين إلى 120 حرفاً. | services/manual-provisioning.service.ts، services/merchant-store.service.ts، services/registration.service.ts |
| `INVALID_STORE_SLUG` | 422 | رابط المتجر مطلوب. | services/merchant-store.service.ts، services/registration.service.ts، services/store-link.ts |
| `INVALID_STORE_STATUS` | 422 | المنصّة توقف المتجر (suspended) أو تعيده (active). | services/availability/store-status.ts |
| `INVALID_TICKET` | 422 | إجمالي التذكرة يتجاوز الحدّ الأقصى المسموح — قسّم البيعة. | services/pos.service.ts |
| `INVALID_TICKET_LINE` | 422 | سطر بيع غير صالح: الكمية عدد موجب والسعر عدد صحيح غير سالب. | services/pos.service.ts |
| `INVALID_TOP_PRODUCTS_SORT` | 422 | الترتيب حسب الإيراد أو عدد القطع. | services/analytics.service.ts |
| `INVALID_TOTP_CODE` | 422 | الرمز غير صحيح. تأكد أن وقت هاتفك مضبوط تلقائياً. | services/account-totp.ts، services/platform-staff-totp.service.ts |
| `INVALID_TRACKING_REQUEST` | 400 | رقم الطلب ورقم الهاتف مطلوبان. | services/order-tracking.service.ts |
| `INVALID_UNSUBSCRIBE_TOKEN` | 400 | رابط إلغاء الاشتراك غير صالح أو منتهٍ. | notifications/messaging-compliance.service.ts |
| `INVALID_VERIFICATION` | 400 | قل هل المتجر موثَّق أم لا. | services/store-verification.service.ts |
| `INVALID_VERIFICATION_NOTE` | 400 | الملاحظة حتى 500 حرف. | services/store-verification.service.ts |
| `INVALID_WALLET_NUMBER` | 422 | رقم المحفظة أو الحساب يجب أن يكون أرقاماً (6–30 خانة). | services/payment-methods.service.ts |
| `INVITATION_NEEDS_A_STORE` | 409 | افتح متجراً أوّلاً — منه يدخل المدعوّ. | services/merchant-team-invitation.service.ts |
| `INVITATION_TAKES_NO_PASSWORD` | 400 | الدعوة لا تحمل كلمة مرور ولا اسماً: يدخل بحسابه هو، ولا يتغيّر شيءٌ فيه. | services/merchant-team-invitation.service.ts |
| `JOBS_NOT_RUNNING` | 503 | المهام التلقائيّة لا تعمل الآن. | modules/job-clock/routes.ts |
| `LANDING_NEEDS_GUEST_CHECKOUT` | 422 | نموذج الطلب في صفحة المنتج يحتاج الشراء كضيف — فعّله معه، أو أوقف النموذج أولاً. | services/landing/rules.ts |
| `LANDING_NOT_ENABLED` | 422 | هذا المنتج يُطلب من السلة. | modules/landing-orders/service.ts |
| `LAST_PAYMENT_METHOD` | 422 | لا يمكن إطفاء آخر وسيلة دفع — فعّل وسيلة أخرى أولاً. | services/payment-methods.service.ts |
| `LAST_TEAM_MANAGER` | 409 | لا يمكن إزالة آخر عضوية تملك صلاحية إدارة الفريق — أضف مديراً آخر أولاً. | services/soft-delete/soft-delete.service.ts |
| `LEGAL_VERSION_CONFLICT` | 409 | حُفظت نسخة أحدث للتوّ، أعد التحميل | modules/platform-legal/service.ts |
| `LEGAL_VERSION_NOT_FOUND` | 404 | هذه النسخة غير موجودة | modules/platform-legal/service.ts |
| `LOYALTY_DISABLED` | 422 | برنامج النقاط غير مفعّل في هذا المتجر. | services/loyalty.service.ts |
| `MAIL_NOT_FAILED` | 409 | هذه الرسالة أُرسلت أو تنتظر الإرسال. | modules/platform-mail/service.ts |
| `MAIL_NOT_FOUND` | 404 | الرسالة غير موجودة. | modules/platform-mail/service.ts |
| `MAIL_NOT_RESENDABLE` | 409 | لا تُعاد هذه الرسالة: انتهت صلاحيّة رابطها، أو لم يعد لها عنوان. | modules/platform-mail/service.ts |
| `MAIL_NOT_SET` | 409 | بريد المنصة غير مضبوط بعد، فلن يصلك أي تنبيه. | modules/platform-monitoring/alerts.ts |
| `MAIL_REFUSED` | 502 | رفضت شركة البريد الرسالة. اطلب من مبرمج المنصة فحصها. | modules/platform-monitoring/alerts.ts |
| `MAINTENANCE_WINDOW_NOT_FOUND` | 404 | لا نافذة بهذا الرقم في هذا المتجر. | services/maintenance.service.ts |
| `MAINTENANCE_WINDOW_NOT_LIVE` | 409 | هذه النافذة انتهت أو أُلغيت من قبل. | services/maintenance.service.ts |
| `MAINTENANCE_WINDOW_PLATFORM_OWNED` | 403 | هذه النافذة من المنصّة — تواصل مع الدعم لرفعها. | services/maintenance.service.ts |
| `MALFORMED_REQUEST` | 400 | في الرابط أو في ما أُرسل معه خطأ. ارجع إلى الصفحة وحاول من جديد. | http/caller-errors.ts |
| `MALL_NOT_FOUND` | 404 | المول غير موجود. | modules/market-home/home.service.ts، modules/market-home/lists.service.ts |
| `MANUAL_ORDER_LINES_REFUSED` | 422 | سطر أو أكثر لا يُطلب: منتج غير متاح، أو كمية فوق المتوفّر، أو خصم فوق سعر السطر. | modules/manual-orders/service.ts |
| `MAP_BOX_INVALID` | 422 | حدود الخريطة غير صالحة. | modules/market-stores/directory.service.ts |
| `MAP_TILE_NOT_FOUND` | 404 | لا خريطة لهذا المكان. | modules/market-stores/map-tiles.service.ts |
| `MAP_TILE_UPSTREAM` | 502 | تعذّر جلب الخريطة الآن. | modules/market-stores/map-tiles.service.ts |
| `MAP_TILES_OFF` | 404 | خلفيّة الخريطة غير مفعّلة. | modules/market-stores/map-tiles.service.ts |
| `MARKET_DECISION_NOT_ALLOWED` | 409 | لا يمكن اتّخاذ هذا القرار على حالة المتجر الحاليّة. | modules/market-stores/moderation.service.ts |
| `MARKET_LISTING_ALREADY_REQUESTED` | 409 | طلبك قيد المراجعة. | modules/market-stores/profile.service.ts |
| `MARKET_NOT_LISTED` | 409 | متجرك ليس في السوق. | modules/market-stores/profile.service.ts |
| `MARKET_NOT_READY` | 409 | — | services/market-door.ts |
| `MARKET_PROFILE_INCOMPLETE` | 422 | أكمل ملفّ المتجر قبل طلب الانضمام إلى السوق. | modules/market-stores/profile.service.ts |
| `MEMBERSHIP_OUTRANKS_YOU` | 403 | هذا الزميل يملك صلاحيّات لا تملكها — يغيّر عضويّته التاجر. | services/staff-delegation.ts |
| `MERCHANT_CELL_SPLIT` | 409 | — | http/separation-refusals.ts |
| `MERCHANT_DISABLED` | 403 | حساب التاجر موقوف — تواصل مع إدارة المنصة. | auth/api-key-actor.ts، auth/merchant-membership.ts، auth/staff-permissions.ts و3 غيرها |
| `MERCHANT_INVITATION_EXPIRED` | 410 | — | auth/merchant-invitation.ts |
| `MERCHANT_INVITATION_PENDING` | 409 | لم يقبل الدعوة بعد — هو وحده من يفعّل عضويّته بقبولها. | services/merchant-team.service.ts |
| `MERCHANT_MEMBER_EXISTS` | 409 | هذا الشخص في فريقك الإداري أصلاً. | services/merchant-team-invitation.service.ts |
| `MERCHANT_NO_ACTIVE_STORE` | 403 | حسابك سليم، لكن لا متجر مرتبط به حالياً. تواصل مع إدارة المنصة. | auth/merchant-landing.ts |
| `MERCHANT_NOT_FOUND` | 404 | لا تاجر بهذا البريد. | http/routes/platform-services.ts، services/target-exists.ts |
| `MERCHANT_PENDING_APPROVAL` | 403 | طلب تسجيلك قيد مراجعة إدارة المنصة؛ ستصلك الموافقة قريباً. | auth/auth.service.ts |
| `MERCHANT_PERMISSION_DENIED` | 403 | دورك في فريق التاجر لا يشمل هذا. | auth/merchant-context.ts |
| `MERCHANT_PLACEMENT_SHARED` | 409 | — | http/separation-refusals.ts |
| `MERCHANT_SCOPE_DENIED` | 403 | هذه الصفحة لصاحب المتجر وفريقه الإداري. | auth/merchant-context.ts |
| `MERCHANT_STILL_SUSPENDED` | 409 | تاجر هذا المتجر موقوف — ارفع إيقاف التاجر من شاشة التجار. | services/availability/store-status.ts |
| `MERCHANT_STORE_CONTEXT_NOT_FOUND` | 404 | المتجر النشط غير متاح لهذا التاجر. | services/merchant-store.service.ts |
| `MERCHANT_WIDE_SETTING_DENIED` | 403 | هذا الإعداد يسري على كلّ متاجر التاجر، فيغيّره التاجر نفسه أو مديره العام. | auth/permission-check.ts |
| `MESSAGE_NOT_FOUND` | 404 | الرسالة غير موجودة. | modules/messaging/inbox.ts، modules/messaging/moderation.ts، modules/messaging/thread.ts |
| `MESSAGING_BY_WHATSAPP` | 409 | — | modules/messaging/by-whatsapp.ts |
| `MISSING_MERCHANT_STORE_CONTEXT` | 500 | — | auth/identity.ts |
| `MISSING_SESSION` | 401 | سجّل الدخول لمتابعة هذه الخطوة. | auth/staff-permissions.ts، http/shared.ts |
| `MISSING_STAFF_MEMBERSHIP_CONTEXT` | 500 | — | auth/identity.ts |
| `NO_ACTIVE_SUBSCRIPTION` | 403 | لا يوجد اشتراك نشط لهذا التاجر؛ راجِع إدارة المنصة. | services/entitlement/plans.ts |
| `NO_COMBINATION_SHOWN` | 422 | أبقِ تركيبة واحدة ظاهرة على الأقل. | modules/product-options/service.ts |
| `NO_EMAIL` | 409 | لا بريد في حسابك. | modules/customer-sign-in/service.ts |
| `NO_SPINS_LEFT` | 409 | انتهت لفّاتك. لفّة جديدة غداً، أو اكسب لفّات بالتسوّق. | modules/market-wheel/wheel/play.ts |
| `NOT_A_CODES_PRODUCT` | 422 | اجعل المنتج «رموزاً» قبل رفع الرموز. | modules/digital-products/service.ts |
| `NOTHING_TO_COUNT` | 422 | لا يوجد منتج يُعدّ هنا. اختر قسماً آخر. | modules/stock-count/service.ts |
| `NOTHING_TO_UPDATE` | 422 | لا يوجد تغيير لتطبيقه. | services/store-banner.service.ts |
| `NUMBER_LINK_INVALID` | 404 | الرابط غير صالح. | services/phone-codes/number-owner.ts |
| `NUMBER_NOT_FREEABLE` | 409 | لا يُحرَّر هذا الرقم: أكّده صاحبه، أو على حسابه طلبات. وصاحب الرقم يستعيد حسابه برمز. | modules/customer-erasure/unclaimed.ts |
| `OPTION_LISTS_FULL` | 409 | — | modules/product-options/lists.ts |
| `ORDER_BELOW_MINIMUM` | 422 | — | services/storefront/order-terms.ts |
| `ORDER_CLOSED` | 409 | الطلب ملغى أو مُرجَع؛ لا يُسلَّم شيء. | modules/digital-products/routes.ts |
| `ORDER_CONTACT_CLOSED` | 409 | يُسجَّل التأكيد لطلب أرسله الزبون ولم يبدأ تجهيزه بعد. | services/orders/contact-marks.ts |
| `ORDER_LIMIT_EXCEEDED` | 422 | منتج أو أكثر يتجاوز الحد المسموح في الطلب الواحد. | modules/market-cart/cart/rules.ts، services/storefront/cart.ts، services/storefront/checkout.ts |
| `ORDER_NOT_CANCELLABLE` | 409 | بدأ المتجر بتجهيز طلبك، فلم يعد إلغاؤه من هنا ممكناً. تواصل مع المتجر. | modules/market-orders/after-sales/shopper.ts، services/order-self-cancel.service.ts |
| `ORDER_NOT_EXCHANGEABLE` | 409 | الاستبدال لطلب مستلَم لم يُرجَع. حالة هذا الطلب تغيّرت. | services/returns/exchange.ts |
| `ORDER_NOT_FOUND` | 404 | الطلب غير موجود. | modules/digital-products/routes.ts، modules/market-cart/checkout/orders.ts، modules/market-orders/after-sales/shopper.ts و2 غيرها |
| `ORDER_NOT_INVOICED` | 409 | لا فاتورة لطلب أُلغي أو رُفض. | modules/customer-invoice/service.ts |
| `ORDER_NOT_RATABLE` | 422 | التقييم متاح بعد استلام الطلب. | modules/market-orders/after-sales/shopper.ts |
| `ORDER_NOT_RETURNABLE` | 422 | الإرجاع متاح للطلبات المستلمة فقط. إن لم يصلك الطلب بعد، تواصل مع المتجر. | services/return-request.service.ts |
| `ORDER_NOT_RETURNED` | 422 | التسوية اليدوية متاحة للطلبات المرتجعة فقط. | services/finance/ledger.ts |
| `ORDER_PAYMENT_PENDING` | 422 | الزبون لم يُكمل الدفع الإلكترونيّ بعد — اقبل الطلب بعد وصول الدفع. | services/order-lifecycle.service.ts |
| `ORDER_TAGS_CONFLICT` | 409 | عُدّلت وسوم هذا الطلب من جهاز آخر في اللحظة نفسها — أعِد فتح الطلب وحفظ الوسوم من جديد. | http/duplicate-refusals.ts، http/errors.ts |
| `ORDER_TOTAL_CHANGED` | 409 | تغيّر مجموع الطلب قبل التأكيد. راجع المجموع الجديد ثم أكّد الطلب. | services/storefront/agreed-price.ts |
| `ORDER_TOTAL_TOO_LARGE` | 422 | مبلغ الطلب أكبر من المسموح لطلبٍ واحد — قسّمه على أكثر من طلب. | modules/manual-orders/service.ts، services/storefront/checkout.ts |
| `ORDER_TRANSITION_FAILED` | 500 | تعذّر تغيير حالة الطلب. حاول مرة أخرى. | services/order-lifecycle.service.ts |
| `ORDER_VERSION_CONFLICT` | 409 | تغيّر الطلب من نافذة أخرى. حدّث الصفحة ثم أعد المحاولة. | services/delivery/handover.ts، services/order-lifecycle.service.ts، services/order-self-cancel.service.ts |
| `OVERRIDE_NOT_FOUND` | 404 | التجاوز المطلوب غير موجود. | services/availability/overrides.ts |
| `OVERRIDE_TARGET_REQUIRED` | 422 | بريد التاجر نصّ. | http/routes/platform-services.ts، services/availability/overrides.ts |
| `OWN_DEVICE` | 409 | هذا جهازك الحالي. اخرج منه من القائمة. | modules/platform-monitoring/sign-ins.ts |
| `OWNER_ONLY` | 403 | — | services/entitlement/subscription-payments.ts |
| `OWNER_ONLY_FIELD` | 403 | — | http/routes/platform.ts |
| `PAID_DAYS_LEFT` | 409 | — | services/entitlement/plan-change.ts |
| `PARTNER_ALREADY_LINKED` | 409 | حسابك في السوق مربوط بحساب آخر في التطبيق. | modules/market-partner/partner/sign-in.ts |
| `PARTNER_BODY_INVALID` | 400، 422 | جسم الطلب غير صالح. | modules/market-partner/partner/complete.ts، modules/market-partner/routes.ts |
| `PARTNER_NOT_LINKED` | 422 | — | modules/market-partner/partner/links.ts |
| `PARTNER_OFF` | 404 | التطبيق الشريك غير مربوط. | modules/market-partner/partner/config.ts |
| `PARTNER_PHONE_HAS_PASSWORD_ACCOUNT` | 409 | هذا الرقم مسجّل في السوق بكلمة مرور — ادخل بها، أو تواصل مع الدعم إن لم تسجّله أنت. | modules/market-partner/partner/sign-in.ts |
| `PARTNER_PHONE_INVALID` | 422 | رقم الهاتف من التطبيق غير صالح. | modules/market-partner/partner/sign-in.ts |
| `PARTNER_PHONE_MISMATCH` | 409 | رقم هاتفك في التطبيق تغيّر — ادخل السوق برقمك وكلمة المرور، أو تواصل مع الدعم. | modules/market-partner/partner/sign-in.ts |
| `PARTNER_SIGNATURE_INVALID` | 401 | توقيع الطلب غير صحيح. | modules/market-partner/partner/complete.ts |
| `PARTNER_TOKEN_EXPIRED` | 401 | انتهت صلاحيّة رابط الدخول — افتح السوق من التطبيق مجدداً. | modules/market-partner/partner/sign-in.ts |
| `PARTNER_TOKEN_INVALID` | 401 | رابط الدخول غير صالح — افتح السوق من التطبيق مجدداً. | modules/market-partner/partner/sign-in.ts |
| `PARTNER_TOKEN_USED` | 401 | استُعمل رابط الدخول هذا من قبل — افتح السوق من التطبيق مجدداً. | modules/market-partner/partner/sign-in.ts |
| `PASSWORD_CHANGE_REQUIRED` | 403 | كلمة المرور الحالية اختارها التاجر عند إضافتك. غيّرها من «الأمان» لتتابع — بعدها لا يعرفها غيرك. | auth/merchant-context.ts، auth/merchant-password.ts، auth/staff-permissions.ts |
| `PASSWORD_REQUIRED` | 422 | اكتب كلمة مرور حسابك لتأكيد الحذف. | modules/customer-erasure/routes.ts |
| `PASSWORD_UNCHANGED` | 422 | كلمة المرور الجديدة مطابقة للحالية. اختر كلمة مختلفة. | services/password.service.ts |
| `PAYMENT_ALREADY_CORRECTED` | 409 | هذه الدفعة مُصحَّحة من قبل. | services/entitlement/payment-correction.ts، services/finance/merchant-payments.ts |
| `PAYMENT_AMOUNT_MISMATCH` | 422 | المبلغ في الإشعار لا يطابق الطلب. | modules/market-payments/payments/after-order.ts، modules/market-payments/payments/card.ts |
| `PAYMENT_LINK_IN_PROGRESS` | 409 | دفعتك السابقة لهذا المتجر قيد الإكمال — انتظر دقائق وستظهر في طلباتك. | modules/market-partner/partner/links.ts |
| `PAYMENT_LINK_NOT_FOUND` | 404 | رابط الدفع غير موجود. | modules/market-partner/partner/links.ts |
| `PAYMENT_METHOD_NOT_SUPPORTED` | 422 | الدفع الإلكترونيّ غير متاح الآن. | modules/market-cart/checkout/place.ts، modules/market-payments/payments/card.ts، modules/market-payments/payments/instalments.ts و1 غيرها |
| `PAYMENT_METHOD_UNAVAILABLE` | 422 | — | services/payment-methods.service.ts |
| `PAYMENT_NOT_FOUND` | 404 | عملية الدفع غير موجودة. | modules/market-payments/payments/after-order.ts، modules/market-payments/payments/card.ts، modules/market-payments/payments/screens.ts و1 غيرها |
| `PAYMENT_NOT_LAST` | 409 | تُصحَّح آخر دفعة على الاشتراك. صحّح ما بعدها أولاً. | services/entitlement/payment-correction.ts |
| `PAYMENT_NOTIFICATION_EMPTY` | 400 | إشعار فارغ. | modules/market-payments/routes.ts |
| `PAYMENT_PROVIDER_UNAVAILABLE` | 502 | تعذّر الوصول إلى بوابة الدفع — لم يُحتسب أيّ مبلغ وأُلغي الطلب. جرّب مرّة أخرى أو ادفع نقداً. | modules/market-payments/payments/card.ts |
| `PAYMENT_SIGNATURE_INVALID` | 401 | توقيع الإشعار غير صحيح. | modules/market-payments/payments/card.ts |
| `PAYMENTS_OFF` | 404 | الدفع الإلكترونيّ غير مفعّل. | modules/market-payments/payments/card.ts |
| `PHONE_CODE_REQUIRED` | 428 | أكّد رقمك برمز يصلك، ثم يُرسل طلبك. | modules/market-account/phone.ts، services/phone-codes/order-check.ts |
| `PHONE_CODES_OFF` | 409 | استعد كلمة المرور من بريدك الإلكترونيّ. | modules/market-account/recover.ts |
| `PICKUP_NOT_AVAILABLE` | 422 | هذا المتجر لا يتيح الاستلام من المتجر. | services/storefront/checkout.ts |
| `PINNED_PRODUCT_NOT_FOUND` | 422 | أحد المنتجات المختارة ليس من منتجات متجرك أو حُذف. حدّث الصفحة واختر من جديد. | services/pinned-products.ts |
| `PLAN_FEATURE_LOCKED` | 403 | — | services/entitlement/switches.ts |
| `PLAN_FIT_NOTHING` | 409 | باقتك تتسع لكل ما عندك، فلا شيء تختاره. | services/plan-fit/choose.ts |
| `PLAN_LIMIT_EXCEEDED` | 403 | — | services/entitlement/usage.ts، services/storefront/checkout.ts |
| `PLAN_NOT_AVAILABLE` | 409 | الباقة المطلوبة لم تعد متاحة — أُرشفت بعد إرسال الطلب. | services/entitlement/merchants.ts |
| `PLAN_NOT_BILLED` | 409 | الباقة المجانية لا تُدفع. انقله إلى غيرها. | services/entitlement/subscription-payments.ts |
| `PLAN_NOT_FOUND` | 404 | لا باقة بهذا الرمز. | http/routes/platform-services.ts |
| `PLATFORM_ACCESS_REVOKED` | 401 | أُوقف حساب طاقم المنصة هذا ولم تعد الجلسة صالحة للاستخدام. | auth/platform-permissions.ts |
| `PLATFORM_ADDRESS_ONLY` | 404 | هذا العنوان يفتح متجره فقط. افتح هذه الصفحة على عنوان المنصّة. | http/store-address.ts |
| `PLATFORM_BRAND_NOT_FOUND` | 404 | العلامة غير موجودة. | modules/platform-brands/service.ts |
| `PLATFORM_BRAND_TAKEN` | 409 | توجد علامة بهذا الاسم أو العنوان. | modules/platform-brands/service.ts |
| `PLATFORM_COUPON_ACCOUNT_ONLY` | 422 | كوبونات السوق لحسابات السوق فقط. | services/platform-rewards.service.ts |
| `PLATFORM_COUPON_NOT_APPLICABLE` | 422 | — | services/platform-rewards.service.ts |
| `PLATFORM_COUPON_NOT_HELD` | 404 | هذا الكوبون ليس في كوبوناتك. | services/platform-rewards.service.ts |
| `PLATFORM_COUPON_USED` | 409 | استُخدم هذا الكوبون في طلب آخر. | services/platform-rewards.service.ts |
| `PLATFORM_ICON_NOT_SQUARE` | 422 | الأيقونة يجب أن تكون مربّعة. | modules/platform-identity/pictures.ts |
| `PLATFORM_LOGO_TOO_SMALL` | 422 | — | modules/platform-identity/pictures.ts |
| `PLATFORM_PERMISSION_DENIED` | 403 | — | auth/platform-permissions.ts |
| `PLATFORM_THREAD_NOT_FOUND` | 404 | المحادثة غير موجودة. | modules/messaging/platform-desk.ts |
| `POINTS_NOT_ENOUGH` | 409 | — | modules/market-rewards/rewards/coupons.ts |
| `PREORDER_CAP_REACHED` | 422 | اكتمل الحجز المسبق لمنتج أو أكثر في سلتك أو لم يبقَ منه ما طلبت. راجع السلة. | modules/manual-orders/service.ts، services/preorder-bookings.ts |
| `PREORDER_CAP_REQUIRED` | 422 | اكتب سقف الحجز: كم قطعة تقبل قبل أن يتوقّف الحجز. | services/preorder-bookings.ts |
| `PRESCRIPTION_ALREADY_SUBMITTED` | 409، 422 | وصفة هذا الطلب قيد المراجعة أو مقبولة بالفعل. | services/prescription.service.ts |
| `PRESCRIPTION_NOT_APPROVED` | 422 | هذا الطلب يحتاج وصفة مقبولة قبل تجهيزه. | services/order-lifecycle.service.ts |
| `PRESCRIPTION_NOT_REQUIRED` | 422 | هذا الطلب لا يحتاج وصفة. | services/prescription.service.ts |
| `PRESCRIPTION_NOT_REVIEWABLE` | 422 | تُقبل الوصفة أو تُرفض وهي قيد المراجعة فقط. | services/prescription.service.ts |
| `PREVIEW_LINK_EXPIRED` | 410 | انتهت صلاحيّة رابط المعاينة (24 ساعة). اطلب من المتجر رابطاً جديداً. | services/product-previews.service.ts |
| `PREVIEW_LINK_NOT_FOUND` | 404 | رابط المعاينة غير صحيح. | services/product-previews.service.ts |
| `PRICE_CHANGED` | 409 | تغيّر سعر الرموز. راجع السعر ثم أضف الرصيد. | services/message-credit/topups.ts |
| `PRICE_CHANGED_SINCE` | 409 | — | modules/price-table/service.ts |
| `PRINT_BATCH_TOO_LARGE` | 400 | — | services/order-print.service.ts |
| `PRIZE_ALREADY_WON` | 409 | رُبحت هذه الجائزة؛ لا يتغيّر نوعها ولا قيمتها. أضف جائزة جديدة. | modules/market-wheel/wheel/owner.ts |
| `PRIZE_NOT_FOUND` | 404 | الجائزة غير موجودة. | modules/market-wheel/wheel/owner.ts |
| `PRIZE_STOCK_BELOW_WON` | 422 | — | modules/market-wheel/wheel/owner.ts |
| `PRODUCT_ALREADY_PUBLISHED` | 409 | المنتج منشور ويراه الزبائن — شارك رابطه العاديّ بدل رابط المعاينة. | services/product-previews.service.ts |
| `PRODUCT_DUPLICATE_FAILED` | 500 | تعذر إنشاء نسخة المنتج. | services/product-copy.service.ts |
| `PRODUCT_HAS_ACTIVE_RESERVATION` | 409 | هذا المنتج عليه حجز مخزون نشط لطلب قائم — لا يمكن إزالته الآن. | services/soft-delete/fk-violations.ts، services/soft-delete/soft-delete.service.ts |
| `PRODUCT_HAS_OPEN_ORDERS` | 409 | لهذا المنتج طلبات لم تكتمل؛ أكملها أو ألغها ثمّ غيّر ما يسلّمه. | modules/digital-products/service.ts |
| `PRODUCT_IMAGES_CHANGED` | 409 | تغيّرت صور المنتج منذ فتحتَ الصفحة. راجعها ثم رتّبها من جديد. | services/product-images.service.ts |
| `PRODUCT_IMAGES_FULL` | 422 | — | services/product-images.service.ts |
| `PRODUCT_IN_ACTIVE_CART` | 409 | هذا المنتج في سلة زبون يتسوّق الآن. أخفِه، أو أزِله بعد يوم بلا حركة على تلك السلة. | services/soft-delete/fk-violations.ts، services/soft-delete/soft-delete.service.ts |
| `PRODUCT_NOT_FOUND` | 404، 422 | المنتج غير موجود في متجرك. | modules/digital-products/service.ts، modules/market-campaigns/campaigns/deals.ts، modules/market-cart/cart/rules.ts و6 غيرها |
| `PRODUCT_NOT_ON_ORDER` | 422 | أحد المنتجات المُقيَّمة ليس في هذا الطلب. | modules/market-orders/after-sales/shopper.ts |
| `PRODUCT_SALE_WINDOW` | 422 | — | services/product-sale-fields.ts |
| `PRODUCT_UNAVAILABLE` | 422 | منتج أو أكثر في سلتك لم يعد متوفراً. راجع السلة. | services/storefront/checkout.ts |
| `PRODUCT_WITHOUT_PICTURE` | 422 | أضف صورة لهذا المنتج أولاً، فلا يظهر في السوق منتج بلا صورة. | modules/market-campaigns/campaigns/deals.ts |
| `PUSH_BROADCAST_WEEKLY` | 429 | إشعار واحد للمتابعين في الأسبوع. | modules/push-notifications/broadcast.ts |
| `PUSH_ENDPOINT_REFUSED` | 422 | عنوان الإشعارات ليس من خدمة متصفّح معروفة. | modules/push-notifications/subscriptions.ts |
| `PUSH_NOT_CONFIGURED` | 409 | الإشعارات غير مفعّلة على المنصّة بعد. | modules/push-notifications/broadcast.ts، modules/push-notifications/subscriptions.ts |
| `PUSH_QUIET_HOURS` | 422 | — | modules/push-notifications/broadcast.ts |
| `RATE_LIMITED` | 429 | محاولات كثيرة. حاول مرة أخرى بعد قليل. | http/routes/store-traffic.ts، modules/store-export/routes.ts، services/phone-codes/order-check.ts و1 غيرها |
| `RATING_WINDOW_CLOSED` | 422 | — | modules/market-orders/after-sales/shopper.ts |
| `REASON_REQUIRED` | 422 | اكتب سبب الفرق ثم أغلق اليوم. | modules/till/days.ts |
| `RECEIVED_EXCEEDS_TOTAL` | 422 | المبلغ المستلَم أكبر من مبلغ الطلب — راجع المبلغ أو الخصم. | modules/manual-orders/service.ts |
| `REEL_CHANGED` | 409 | تغيّر هذا المقطع للتوّ — حدّث القائمة. | modules/market-reels/reels.service.ts |
| `REEL_NOT_FOUND` | 404 | المقطع غير موجود. | modules/market-reels/reels.service.ts |
| `REEL_QUEUE_FULL` | 409 | — | modules/market-reels/reel-quota.ts |
| `REEL_REJECTION_NOTE_REQUIRED` | 422 | اكتب سبب الرفض — يراه المتجر. | modules/market-reels/reels.service.ts |
| `REEL_TOO_LARGE` | 413 | المقطع أكبر من 30 ميغابايت. | services/storage/reels.ts |
| `REEL_TYPE_NOT_ALLOWED` | 422 | المقطع يجب أن يكون فيديو MP4 أو MOV أو WebM. | services/storage/reels.ts |
| `REEL_VIDEO_REQUIRED` | 422 | اختر المقطع. | modules/market-reels/reels.service.ts |
| `REFUND_NOT_ASKED` | 409 | لم يُطلب إرجاع هذا المبلغ. | modules/market-payments/payments/after-order.ts |
| `REFUSAL_REASON_REQUIRED` | 422 | اكتب سبب الرفض بين 3 و300 حرف: يصل إلى التاجر كما هو. | services/registration.service.ts |
| `REGISTRATION_NOT_DECIDED` | 409 | هذا التاجر لم يُعتمد بعد — قرار طلبه يُتّخذ من «طلبات التسجيل». | services/merchant-suspension.service.ts |
| `RELIABILITY_DAILY_LIMIT` | 429 | — | modules/customer-reliability/service.ts |
| `REPLACEMENT_ON_ITS_WAY` | 409 | — | services/returns/exchange.ts |
| `REPORT_ALREADY_DECIDED` | 409 | بُتّ في هذا البلاغ من قبل. | modules/messaging/moderation.ts |
| `REPORT_NOT_ALLOWED` | 422 | تُبلغ عن رسالة كتبها الطرف الآخر فقط. | modules/messaging/moderation.ts |
| `REPORT_NOT_FOUND` | 404 | البلاغ غير موجود. | modules/messaging/moderation.ts |
| `REPORT_RANGE_TOO_LONG` | 422 | أطول مدة للتقرير سنة واحدة. اختر مدة أقصر. | services/analytics.service.ts |
| `REQUEST_BODY_TOO_LARGE` | 413 | حجم الطلب يتجاوز الحد المسموح (1 ميغابايت). | http/caller-errors.ts |
| `RESERVATION_NOT_INSPECTABLE` | 409 | حالة هذا الحجز لا تقبل الفحص. | services/return-inspection.service.ts |
| `RESERVED_STORE_SLUG` | 422 | هذا الرابط محجوز للمنصة — اختر رابطاً آخر لمتجرك. | http/errors.ts، services/reserved-slugs.ts |
| `RESOURCE_NOT_FOUND` | 404 | أحد المنتجات ليس في متجرك. حدّث الجدول. | auth/demo-guest.ts، demo/demo-mode.ts، http/app.ts و105 غيرها |
| `RESOURCE_REFERENCED` | 409 | لا يمكن تنفيذ العملية: هذا العنصر مرتبط بسجلات أخرى. | http/errors.ts |
| `RESTORE_BAD_ZIP` | 422 | الملف ليس ZIP سليماً. ارفع النسخة كما نزّلتها. | services/export/catalog-extras.ts، services/export/restore.ts، services/export/unzip.ts |
| `RESTORE_FILE_REQUIRED` | 422 | أرفق ملف النسخة (ZIP). | modules/store-export/routes.ts |
| `RESTORE_NOT_A_COPY` | 422 | هذا الملف ليس نسخة متجر من كودك. | services/export/restore.ts |
| `RESTORE_TOO_LARGE` | 422 | النسخة أكبر ممّا تقبله الاستعادة. | services/export/unzip.ts |
| `RETURN_ALREADY_DECIDED` | 409 | أُجيب على هذا الطلب مسبقاً. | services/return-request.service.ts |
| `RETURN_ALREADY_INSPECTED` | 409 | هذا المرتجع فُحص سابقاً — القرار الأول يبقى. | services/return-inspection.service.ts |
| `RETURN_ALREADY_REQUESTED` | 409 | لديك طلب إرجاع مفتوح لهذا الطلب. | services/return-request.service.ts |
| `RETURN_CHANGED` | 409 | تغيّر هذا الوصل بعد أن فتحته: أُرجعت منه قطع أو أُغلق. افتحه من جديد. | modules/till/returns.ts |
| `RETURN_NOT_FOUND` | 404 | لا يوجد طلب إرجاع مفتوح لهذا الطلب. | modules/market-orders/after-sales/shopper.ts |
| `RETURN_REASON_REQUIRED` | 422 | اختر سبب الإرجاع من القائمة قبل تحويل الطلب إلى «مُرجَع». | services/orders/return-reason.ts، services/return-request.service.ts |
| `RETURN_REJECTION_NOTE_REQUIRED` | 422 | رفض طلب الإرجاع يحتاج سبباً — يراه الزبون. | services/return-request.service.ts |
| `RETURN_WINDOW_CLOSED` | 422 | — | services/return-request.service.ts |
| `REVIEW_HIDE_REASON_REQUIRED` | 422 | إخفاء مراجعة يحتاج سبباً مكتوباً — يُسجَّل ويطّلع عليه المالك. | services/product-review.service.ts |
| `REVIEW_PHOTO_NEEDS_REVIEW` | 409 | اكتب تقييمك أوّلاً، ثمّ أرفق الصور معه. | services/reviews/review-photos.ts |
| `REVIEW_PHOTOS_LIMIT` | 409 | — | services/reviews/review-photos.ts |
| `REVIEW_REQUIRES_PURCHASE` | 403 | لا يمكن تقييم منتج لم تشترِه وتستلمه. المراجعات هنا من مشترين فقط. | services/product-review.service.ts |
| `ROUTE_TOO_LONG` | 422 | — | modules/market-stores/directory.service.ts |
| `ROUTE_TOO_SHORT` | 422 | نقطتا البداية والنهاية متقاربتان جدّاً. | modules/market-stores/directory.service.ts |
| `SAME_PLAN_REQUESTED` | 422 | أنت مشترك في هذه الباقة — لا حاجة لطلب جديد. | services/entitlement/merchants.ts |
| `SAVED_REPLIES_FULL` | 409 | — | modules/messaging/saved-replies.ts |
| `SAVED_REPLY_NOT_FOUND` | 404 | الردّ الجاهز غير موجود. | modules/messaging/saved-replies.ts |
| `SECOND_FACTOR_ENROLMENT_REQUIRED` | 403 | فعّل تطبيق المصادقة أولاً — الرمز الثنائي إلزامي لطاقم المنصة قبل الوصول لأي شاشة. | auth/platform-permissions.ts |
| `SECOND_FACTOR_REQUIRED` | 401 | أدخل رمز تطبيق المصادقة. | services/account-totp.ts، services/platform-staff.service.ts |
| `SECOND_FACTOR_STOPPED` | 429 | توقّف إدخال الرمز ساعة بعد عشر محاولات غير صحيحة. إن لم تكن أنت، فغيّر كلمة مرورك الآن. | services/second-factor-attempts.ts |
| `SERVER_BUSY` | 503 | — | services/work/gate.ts |
| `SERVICE_NOT_FOUND` | 404 | الخدمة المطلوبة غير موجودة. | services/availability/catalogue.ts، services/availability/overrides.ts، services/maintenance.service.ts |
| `SETTING_ABOVE_CEILING` | 422 | — | services/config.service.ts |
| `SETTING_LEVEL_NOT_ALLOWED` | 422 | — | services/config.service.ts |
| `SETTING_NOT_ALLOWED` | 422 | — | services/config.service.ts |
| `SETTLEMENT_AMOUNT_CHANGED` | 409 | — | services/finance/settlements.ts |
| `SETTLEMENT_PERIOD_GAP` | 409 | — | services/finance/settlements.ts |
| `SETTLEMENT_PERIOD_OVERLAP` | 409 | — | services/finance/settlements.ts |
| `SHEET_OLD_EXCEL` | 422 | هذا ملف Excel قديم أو مقفول. احفظه بصيغة xlsx بلا قفل، ثم أعِد المحاولة. | services/product-sheet/read.ts |
| `SHEET_UNREADABLE` | 422 | تعذّرت قراءة ملف Excel. افتحه واحفظه من جديد بصيغة xlsx، ثم أعد المحاولة. | services/product-sheet/xlsx.ts |
| `SHOPPER_DISABLED` | 403 | هذا الحساب موقوف. تواصل مع الدعم. | modules/market-account/password-auth.ts، modules/market-partner/partner/sign-in.ts |
| `SHOPPER_EMAIL_REQUIRED` | 422 | البريد الإلكترونيّ مطلوب لاستعادة حسابك. | modules/market-account/account.service.ts، modules/market-account/password-auth.ts |
| `SHOPPER_EMAIL_TAKEN` | 409 | هذا البريد مسجّل لحساب آخر في السوق. | modules/market-account/account.service.ts، modules/market-account/password-auth.ts |
| `SHOPPER_EMAIL_UNCONFIRMED` | 403 | أكّد بريدك الإلكترونيّ أوّلاً — افتح الرابط الذي أرسلناه إليك، أو اطلب رابطاً جديداً من صفحة حسابك. | modules/market-account/phone.ts |
| `SHOPPER_NOT_FOUND` | 404 | لا يوجد متسوّق بهذا الرقم. | modules/market-wheel/wheel/owner.ts |
| `SHOPPER_PHONE_TAKEN` | 409 | هذا الرقم أو البريد مسجّل في السوق. | modules/market-account/password-auth.ts |
| `SHOPPER_SESSION_REQUIRED` | 401 | سجّل الدخول برقم هاتفك للمتابعة. | modules/market-account/shopper-auth.ts |
| `SKU_TAKEN_BY_ACTIVE_PRODUCT` | 409 | — | services/soft-delete/soft-delete.service.ts |
| `SLOT_NOT_FOUND` | 404 | الساعة غير موجودة. | modules/market-campaigns/campaigns/deals.ts، modules/market-campaigns/campaigns/owner.ts |
| `SLOT_OUTSIDE_CAMPAIGN` | 422 | الساعة خارج مدّة الحملة. | modules/market-campaigns/campaigns/owner.ts |
| `SLOT_OVERLAP` | 409 | تتداخل هذه الساعة مع ساعة أخرى في الحملة. | modules/market-campaigns/campaigns/owner.ts |
| `SLOT_STARTED` | 409 | بدأت ساعة هذا العرض؛ لا يتغيّر قراره الآن. | modules/market-campaigns/campaigns/deals.ts، modules/market-campaigns/campaigns/owner.ts |
| `SLUG_TAKEN` | 409 | هذا الرابط مستخدم لفئة أخرى. | modules/market-home/content.service.ts، modules/market-home/lists.service.ts |
| `STAFF_ACCESS_REVOKED` | 401 | عضويتك في هذا المتجر موقوفة — تواصل مع صاحب المتجر. | auth/merchant-membership.ts، auth/staff-permissions.ts |
| `STAFF_ALREADY_ON_TEAM` | 409 | — | services/soft-delete/soft-delete.service.ts |
| `STAFF_EMAIL_ALREADY_REGISTERED` | 409 | هذا البريد لموظّف على المنصّة. إن كان هو الشخص الذي تقصده فأرسل له دعوة، ولن ينضمّ إلى فريقك الإداري إلا إذا قبلها بنفسه. | services/merchant-team.service.ts، services/staff.service.ts |
| `STAFF_EMAIL_TAKEN_SINCE` | 409 | — | services/soft-delete/soft-delete.service.ts |
| `STAFF_INVITATION_GONE` | 409 | سُحبت هذه الدعوة — راجع صاحب العمل. | auth/merchant-invitation.ts، auth/staff-invitation.ts |
| `STAFF_INVITATION_PENDING` | 409 | هذه دعوة لم يقبلها الموظّف بعد — تُفعَّل حين يقبلها بنفسه عند تسجيل دخوله إلى متجرك. | auth/merchant-invitation.ts، auth/staff-invitation.ts، services/staff.service.ts |
| `STAFF_NOT_FOUND` | 404 | لا موظّف بهذا البريد على المنصّة لدعوته. | services/merchant-team.service.ts |
| `STAFF_PERMISSION_DENIED` | 403 | النسخة الكاملة لصاحب المتجر وحده. | auth/staff-permissions.ts، modules/store-export/routes.ts، services/soft-delete/soft-delete.service.ts |
| `STAFF_STORE_CONTEXT_NOT_FOUND` | 404 | ليس لك عضوية نشطة في هذا المتجر. | auth/auth.service.ts، auth/staff-invitation.ts |
| `STOCK_CHANGED` | 409 | — | services/variant-inventory.ts |
| `STOCK_IS_ITS_CODES` | 422 | مخزون هذا المنتج هو رموزه: أضف رموزاً أو احذف منها. | services/variant-inventory.ts |
| `STOCK_RESERVED` | 409 | — | services/variant-inventory.ts |
| `STORE_BOUNDARY_DENIED` | 403 | جلستك لمتجر آخر — سجّل الدخول في هذا المتجر. | auth/api-key-actor.ts، auth/staff-permissions.ts، http/shared.ts و1 غيرها |
| `STORE_BRAND_LIMIT` | 409 | — | modules/store-brands/service.ts |
| `STORE_BRAND_NAME_TAKEN` | 409 | توجد علامة بهذا الاسم في متجرك. | modules/store-brands/service.ts |
| `STORE_COURIER_LIMIT` | 409 | — | modules/store-couriers/service.ts |
| `STORE_COURIER_NAME_TAKEN` | 409 | يوجد مندوب بهذا الاسم في متجرك. | modules/store-couriers/service.ts |
| `STORE_ENVIRONMENT_UNAVAILABLE` | 503 | بيئة هذا المتجر غير متاحة الآن. حاول بعد قليل. | db/tenant-router.ts |
| `STORE_IDENTITY_REQUIRED` | 409 | وثّق هويّة المتجر قبل إعادته للسوق. | modules/market-stores/moderation.service.ts |
| `STORE_IN_MAINTENANCE` | 423 | — | http/shared.ts، services/storefront/checkout.ts |
| `STORE_NOT_ACCEPTING_ORDERS` | 409 | المتجر لا يستقبل طلبات جديدة حالياً — تواصل مع المتجر. | modules/manual-orders/service.ts، services/storefront/checkout.ts |
| `STORE_NOT_FOUND` | 404، 422 | المتجر المطلوب غير موجود. | auth/auth.service.ts، auth/store-by-slug.ts، db/tenant-router.ts و21 غيرها |
| `STORE_NOT_LISTED` | 409 | متجرك ليس معروضاً في السوق بعد. | modules/market-campaigns/campaigns/deals.ts |
| `STORE_NOT_SUSPENDED` | 409 | المتجر لم توقفه المنصّة — حالته قرار التاجر. | services/availability/store-status.ts |
| `STORE_ON_VACATION` | 422 | المتجر في إجازة مؤقتة ولا يستقبل طلبات جديدة حالياً. | services/storefront/checkout.ts |
| `STORE_ROLE_IN_USE` | 409 | — | modules/store-roles/service.ts |
| `STORE_ROLE_LIMIT` | 409 | — | modules/store-roles/service.ts |
| `STORE_ROLE_NAME_TAKEN` | 409 | يوجد دور بهذا الاسم في متجرك. | modules/store-roles/service.ts |
| `STORE_SEPARATED_FROM_MARKET` | 409 | — | http/separation-refusals.ts |
| `STORE_SUSPENDED` | 409 | المتجر موقوف من المنصّة — تواصل مع الدعم. | services/availability/store-status.ts |
| `STORE_TEMPORARILY_READ_ONLY` | 503 | المتجر في صيانة قصيرة ولا يقبل التعديل الآن. حاول بعد قليل. | db/tenant-router.ts |
| `SUBSCRIPTION_CHANGED` | 409 | تغيّر اشتراك هذا التاجر قبل التأكيد. حدّث الصفحة وراجع النتيجة ثم أكّد. | services/entitlement/plan-change.ts |
| `SUSPENSION_REASON_REQUIRED` | 422 | اكتب سبب الإيقاف — يُقرأ لاحقاً في سجلّ التدقيق وعند رفع الإيقاف. | services/merchant-suspension.service.ts |
| `TEAM_MEMBER_LEFT` | 409 | لم يعد هذا الزميل في الفريق. | modules/messaging/team.ts |
| `TEAM_MEMBER_NOT_FOUND` | 404 | هذا الزميل ليس في الفريق. | modules/messaging/team.ts |
| `TEAM_SELF_MESSAGE` | 422 | لا تُراسل نفسك. | modules/messaging/team.ts |
| `TEAM_THREAD_NOT_FOUND` | 404 | المحادثة غير موجودة. | modules/messaging/team.ts |
| `TESTIMONIAL_NOT_FOUND` | 404 | الشهادة غير موجودة. | modules/platform-landing/service.ts |
| `TESTIMONIALS_FULL` | 409 | — | modules/platform-landing/service.ts |
| `TICKET_ALREADY_OPEN` | 409 | لديك تذكرة مفتوحة لهذا الطلب. | modules/market-support/tickets.service.ts |
| `TICKET_ATTACHMENTS_FULL` | 409 | — | modules/market-support/tickets.service.ts |
| `TICKET_AWAITING_SUPPORT` | 409 | انتظر ردّ فريق الدعم أوّلاً. | modules/market-support/tickets.service.ts |
| `TICKET_CLOSED` | 409 | التذكرة مغلقة مسبقاً. | modules/market-support/tickets.service.ts |
| `TICKET_NOT_FOUND` | 404 | التذكرة غير موجودة. | modules/market-support/tickets.service.ts |
| `TICKET_NOT_RESOLVED` | 409 | لم تُعلَّم التذكرة كمحلولة بعد. | modules/market-support/tickets.service.ts |
| `TICKET_RESOLVED` | 409 | أخبرنا أوّلاً: هل حُلّت مشكلتك؟ | modules/market-support/tickets.service.ts |
| `TICKET_REUSED` | 409 | رقم التذكرة استُعمل سابقاً لبيعة مختلفة. | services/pos.service.ts |
| `TICKET_TOTALS_MISMATCH` | 422 | إجمالي التذكرة لا يساوي مجموع أسطرها بعد الخصم — أعد المحاولة من الكاشير. | services/pos.service.ts |
| `TILL_MONTH_FULL` | 409 | — | services/entitlement/till-month.ts |
| `TOO_MANY_ADDRESSES` | 422 | — | modules/market-account/account.service.ts |
| `TOO_MANY_MAINTENANCE_WINDOWS` | 422 | — | services/maintenance.service.ts |
| `TOTP_ALREADY_ENABLED` | 409 | العامل الثاني مفعّل بالفعل. | services/account-totp.ts، services/platform-staff-totp.service.ts |
| `TOTP_NOT_ENABLED` | 409 | العامل الثاني غير مفعّل. | services/account-totp.ts |
| `TOTP_NOT_STARTED` | 409 | ابدأ الربط أولاً. | services/account-totp.ts، services/platform-staff-totp.service.ts |
| `TRANSACTION_CONTENTION` | 503 | الخدمة مزدحمة هذه اللحظة ولم تكتمل العملية. أعد المحاولة بعد ثوانٍ — لم يُخصم شيء ولم يُسجَّل طلب. | http/errors.ts، services/storefront/checkout-queue.ts |
| `UNKNOWN_GOVERNORATE` | 422 | المحافظة غير معروفة. | modules/market-account/account.service.ts، modules/market-catalog/products.service.ts، modules/market-stores/profile.service.ts و1 غيرها |
| `UNKNOWN_MARKET_CATEGORY` | 422 | فئة السوق غير موجودة. | modules/market-account/account.service.ts، modules/market-catalog/merchant.service.ts |
| `UNKNOWN_PLAN` | 422 | الباقة غير موجودة. | services/merchant-audience.ts |
| `UNKNOWN_SETTING` | 422 | — | services/config.service.ts |
| `VALIDATION_FAILED` | 422 | السعر قبل الخصم يجب أن يكون أعلى من السعر. | http/validate.ts، modules/customer-groups/service.ts، modules/delivery-stages/service.ts و2 غيرها |
| `VARIANT_IN_USE` | 409 | هذا الخيار في سلال زبائن الآن — لا يمكن حذفه. أوقفه بدلاً من ذلك. | services/product-catalog.service.ts |
| `VARIANT_NOT_FOUND` | 422 | أحد الأصناف غير موجود في هذا المتجر. | services/pos-sold-lines.ts |
| `VARIANT_REFERENCED_BY_ORDER` | 409 | هذا الخيار مذكور في طلبات سابقة — لا يمكن حذفه. أوقفه بدلاً من ذلك. | services/product-catalog.service.ts |
| `VARIANT_TRASHED` | 409 | أحد أصناف هذه البيعة في سلة المحذوفات — استرجعه أولاً ثم أرجِع البيعة. | services/pos-returns.service.ts، services/return-inspection.service.ts |
| `WALLET_NUMBER_REQUIRED` | 422 | — | services/payment-methods.service.ts |
| `WEAK_PASSWORD` | 400 | — | auth/password-policy.ts |
| `WEBHOOK_LIMIT` | 409 | — | modules/store-webhooks/service.ts |
| `WEBHOOK_NOT_CONFIGURED` | 503 | لم يُضبط سرّ رابط Resend (CODIQ_RESEND_WEBHOOK_SECRET)، فالرابط معطّل. | http/routes/webhooks.ts |
| `WEBHOOK_NOT_FOUND` | 404 | لا يوجد رابط بهذا. | modules/store-webhooks/service.ts |
| `WEBHOOK_SIGNATURE_INVALID` | 401 | توقيع الرابط غير صحيح. | http/routes/webhooks.ts |
| `WEBHOOK_URL_REFUSED` | 422 | — | modules/store-webhooks/service.ts |
| `WHATSAPP_NO_COURIER_MESSAGE` | 422 | لا رسالة للمندوب عن هذا الطلب: لا يوصله أحد، أو انتهى. | services/whatsapp-manual.service.ts |
| `WHATSAPP_NO_RECIPIENT_PHONE` | 422 | لا يوجد رقم هاتف صالح لهذا الطلب، فلا رسالة يمكن إرسالها. | services/whatsapp-manual.service.ts |
| `WHEEL_CLOSED` | 409 | العجلة مسكّرة حالياً. | modules/market-wheel/wheel/play.ts |
| `WHEEL_NOT_FOUND` | 404 | العجلة غير موجودة. | modules/market-wheel/wheel/owner.ts |
| `WHEEL_SLUG_TAKEN` | 409 | توجد عجلة أخرى بهذا الرابط. | modules/market-wheel/wheel/owner.ts |
| `WIN_ALREADY_CLAIMED` | 409 | استلمت هذه الجائزة مسبقاً. | modules/market-wheel/wheel/wins.ts |
| `WIN_CANCEL_NOTE_REQUIRED` | 422 | اكتب سبب الإلغاء — يراه المتسوّق. | modules/market-wheel/wheel/owner.ts |
| `WIN_EXPIRED` | 409 | انتهى وقت استلام هذه الجائزة. | modules/market-wheel/wheel/wins.ts |
| `WIN_NOT_CANCELLABLE` | 409 | لا تُلغى جائزة استُلمت. | modules/market-wheel/wheel/owner.ts |
| `WIN_NOT_FOUND` | 404 | الجائزة غير موجودة. | modules/market-wheel/wheel/owner.ts، modules/market-wheel/wheel/wins.ts |
| `WIN_NOT_SHIPPING` | 409 | الجائزة ليست في الطريق. | modules/market-wheel/wheel/owner.ts |
| `WIN_STATUS_CHANGED` | 409 | تغيّرت حالة الجائزة للتوّ — حدّث الصفحة. | modules/market-wheel/wheel/owner.ts |
| `WISHLIST_FULL` | 422 | — | services/wishlist.service.ts |
