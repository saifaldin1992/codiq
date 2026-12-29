# التكاملات — كلّ ما تتّصل به المنصّة خارجها

كلّ تكامل خلف متغيّر بيئة. **غيابه لا يكسر شيئاً**: الميزة تختفي أو تتراجع إلى بديلٍ أبسط، و`pnpm env:check`
يقول ما ينقص البيئة ولماذا. الأسرار لا تُكتب في المستودع: تُضبط في أسرار الاستضافة ([النشر](DEPLOY_SUPABASE_CLOUDFLARE.md)).

## الخارج: ما تطلبه المنصّة من غيرها

| التكامل | المتغيّرات | بدونه | المرجع |
|---|---|---|---|
| **PostgreSQL** (Supabase) | `CODIQ_POSTGRES_URL`، `CODIQ_POSTGRES_URL_UNPOOLED` (أو `DATABASE_URL`) | لا يعمل الخادم | [النشر](DEPLOY_SUPABASE_CLOUDFLARE.md) |
| **تخزين الصور** (S3 متوافق: R2 أو غيره) | `PRODUCT_S3_BUCKET`، `PRODUCT_S3_ENDPOINT`، `PRODUCT_S3_REGION`، `PRODUCT_S3_ACCESS_KEY_ID`، `PRODUCT_S3_SECRET_ACCESS_KEY`، `PRODUCT_S3_FORCE_PATH_STYLE` | رفع الصور والوصفات معطّل | — |
| **النسخ الاحتياطيّ** (S3 منفصل) | `CODIQ_BACKUP_S3_*` بالأسماء نفسها | لا نسخ خارج القاعدة | [الاستعادة](DISASTER_RECOVERY.md) |
| **البريد** (Resend أو SMTP) | `CODIQ_RESEND_API_KEY` و`CODIQ_MAIL_FROM`، أو `CODIQ_SMTP_HOST` و`CODIQ_SMTP_PORT` و`CODIQ_SMTP_USER` و`CODIQ_SMTP_PASS` و`CODIQ_SMTP_FROM`؛ و`CODIQ_SUPPORT_EMAIL` | الرسائل تُعلَّم «تخطّي» في طابور الإشعارات | ADR-004 |
| **مرسل البريد الثاني** (Cloudflare Email Service) | `CODIQ_CF_MAIL_API_TOKEN` و`CODIQ_CF_MAIL_ACCOUNT_ID`، و`CODIQ_CF_MAIL_FROM` إن اختلف العنوان | لا مرسل ثانٍ: ما رفضه الأوّل يُعاد معه | ق-549 |
| **إشعارات المتصفّح** (Web Push) | `CODIQ_VAPID_PUBLIC_KEY`، `CODIQ_VAPID_PRIVATE_KEY`، `CODIQ_VAPID_SUBJECT` | الإشعارات معطّلة | ق-322 |
| **الدفع الإلكترونيّ والتقسيط** | `CODIQ_PAYMENTS_PROVIDER`، `CODIQ_PAYMENTS_WEBHOOK_SECRET` | الدفع نقداً عند الاستلام فقط. اليوم لا مزوّد حقيقيّ: `fake` للاختبار، ومزوّد حقيقيّ = محوّل جديد في `modules/market-payments/providers.ts`. ومتجر التاجر يحتاج معه مفتاح `store_card_payments` (ق-550) | M13a |
| **رموز الهاتف** | `CODIQ_PHONE_CODES_PROVIDER` | لا رمز يُطلب، والطلبات تمرّ كما هي. اليوم لا شركة رسائل: `fake` للاختبار، والشركة = مرسِل جديد في `services/phone-codes/provider.ts` | ق-515 |
| **رسائل واتساب من رقم المنصّة** | `CODIQ_WHATSAPP_PROVIDER`، ومفتاح المالك `whatsapp_messages` | لا رسالة بالواتساب، والبريد كما هو. اليوم لا شركة: `fake` للاختبار، والشركة = مرسِل جديد في `notifications/whatsapp-provider.ts` | ق-551 |
| **تطبيق شريك** (دخول وروابط دفع) | `CODIQ_PARTNER_APP_ID`، `CODIQ_PARTNER_APP_NAME`، `CODIQ_PARTNER_APP_SECRET`، `CODIQ_PARTNER_APP_PAY_URL` | معطّل (السرّ ٣٢ حرفاً على الأقلّ شرط التفعيل) | M13b |
| **النطاقات الخاصّة** (Cloudflare for SaaS) | `CODIQ_CF_SAAS_ZONE_ID`، `CODIQ_CF_SAAS_API_TOKEN`، `CODIQ_CF_API_BASE` | التحقّق من النطاق يدويّ | [النطاقات](CUSTOM_DOMAINS.md) |
| **التتبّع** (OpenTelemetry) | `CODIQ_OTEL_ENDPOINT`، `CODIQ_OTEL_HEADERS` | لا يُرسَل شيء؛ السجلّ وحده | [التتبّع](TRACING.md) |
| **المساعد الذكيّ** (Claude) | `ANTHROPIC_API_KEY`، `CODIQ_ASSISTANT_MODEL`، `CODIQ_ASSISTANT_SHARE` | مساعد القواعد وحده، بلا نموذج | ر-د، ق-266 |
| **خرائط المتاجر** | `CODIQ_MAP_TILE_URL`، `CODIQ_MAP_TILE_ATTRIBUTION`، `CODIQ_MAP_MAX_ZOOM` | الخريطة تعمل بالدبابيس على خلفيّة سادة | M11 |

**مفاتيح الأمان الداخليّة** (ليست تكاملاً لكنّها في البيئة نفسها): `SESSION_JWT_SECRET` (ومعه `_PREVIOUS` عند
التدوير)، و`CODIQ_ENCRYPTION_KEY` (ومعه `_PREVIOUS`) لتشفير الأسرار في القاعدة، و`CODIQ_PUBLIC_BASE_URL`.

## الداخل: ما يطلبه الآخرون من المنصّة

| التكامل | كيف | المرجع |
|---|---|---|
| **مفاتيح API للتاجر** | `Authorization: Bearer <مفتاح>` بصلاحيّات محدودة (لا فريق ولا إعدادات)، حسب الباقة | [`API_KEYS.md`](API_KEYS.md) |
| **الويب هوك الصادر** | المنصّة ترسل أحداث المتجر موقَّعةً بـHMAC إلى رابط التاجر، وتعيد المحاولة وتسجّلها، حسب الباقة | [`WEBHOOKS.md`](WEBHOOKS.md) |
| **إشعار مزوّد الدفع** | مسار يتحقّق من التوقيع بـ`CODIQ_PAYMENTS_WEBHOOK_SECRET` | M13a |
| **الواجهة البرمجيّة كاملةً** | OpenAPI مولَّد | [`openapi.json`](openapi.json) · [`API_VERSIONING.md`](API_VERSIONING.md) |

## في المتصفّح: ما يضيفه التاجر لمتجره

**بكسلات التسويق** (GA4 وSnapchat، ت-3) تُضبط من إعدادات المتجر لا من البيئة، ولا تُحمَّل قبل موافقة الزائر على
الكوكيز (ح-5). الشيفرة: `client/src/lib/storefront-pixels.ts`.

## ما ليس هنا بعد

- **واتساب** (Meta Cloud API) مرحلةٌ مستقلّة بقرار المالك (ق-245، ق-296). اليوم: زرّ يفتح واتساب برسالة جاهزة (ق-139).
- **شركات التوصيل** (ربط آليّ ومطابقة النقد عبر واجهاتها) المرحلة 25أ. اليوم: التسليم والكشف والمطابقة يدويّاً (ق-246).

**إضافة تكامل جديد:** متغيّرٌ في `config/environment-report.ts` (ليراه `env:check`)، وبديلٌ يعمل حين يغيب، ومزوّدٌ
وهميّ للاختبار (نمط `fake` في الدفع و`fake-notification-provider.ts` في البريد)، وسطرٌ في هذا الجدول.
