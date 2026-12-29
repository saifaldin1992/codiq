# النشر: Neon + Cloudflare + GitHub

```
المتصفّح ──► Cloudflare (DNS · CDN · WAF · نطاقات التجّار)
                 │
                 ▼
          Worker  (deploy/cloudflare/src/index.ts)
                 │  يوزّع الطلبات على INSTANCES نسخة
                 ▼
          Cloudflare Container  ← صورة Dockerfile في جذر المستودع (أوروبا الغربيّة، ق-554)
          (الخادم + عامل الإشعارات)
             │                │
             ▼                ▼
     Neon Postgres       Cloudflare R2 (صور المنتجات · والنسخ الاحتياطيّة في حاوية منفصلة)

GitHub Actions:  ci  ──(نجح، ثم ضغطة المالك)──►  deploy: الهجرات، ثم فحص حساب الخادم، ثم wrangler deploy
                 backup: كلّ ٦ ساعات، تفريغ مُعمّى إلى R2
```

---

## ١. Neon — قاعدة البيانات (ق-571)

1. مشروع لكلّ نسخة من المنصّة: واحد للتجريبيّة وواحد للرئيسيّة. المنطقة فرانكفورت، والإصدار PostgreSQL 17، واسم القاعدة `neondb`.
2. من **Connect** في صفحة المشروع يُنسخ رابطان **كما هما**، بلا زيادة ولا تعديل:

   | الرابط | كيف يُعرف | السرّ في GitHub | من يستعمله |
   |---|---|---|---|
   | المباشر — زر «Connection pooling» مطفأ | لا `-pooler` في اسم المضيف | `CODIQ_DB_URL_DIRECT` | الهجرات والنسخ والتعبئة وحدها |
   | المجمّع — الزر مشغّل | `-pooler` في اسم المضيف | `CODIQ_DB_URL_POOLED` | الخادم |

   ما يحتاجه Prisma في الرابط تضيفه الشيفرة (`phase1-backend/src/db/database-url.ts`): انتظار القاعدة حتى تستيقظ، وعدد
   الاتصالات، ومدّة الاتصال الخامل. وما كُتب في الرابط من هذه يبقى كما كُتب.
3. **إن وُضع الرابطان مقلوبين:** رابط الهجرات يصير مباشراً وحده، ورابط الخادم بلا `-pooler` يوقف النشر قبل أن يتغيّر شيء، والسبب مكتوب بالعربيّ.
4. **الخادم لا يدخل بحساب المالك.** النشر ينشئ الدور `codiq_app` من `CODIQ_APP_DB_PASSWORD` بأمر SQL ويمنحه صلاحيّاته
   (ق-402). لا تنشئه من صفحة Neon: ما يُنشأ هناك يأخذ صلاحيّات المالك، فيرفض النشر أن يضبطه ويقول ذلك. وNeon ترفض كلمة سرّ ضعيفة، فاصنعها بـ`openssl rand -base64 36`.
5. **قبل أن تصير النسخة الجديدة حيّة** يدخل النشر القاعدة برابط الخادم نفسه ويجرّب ما لا يجوز له: إنشاء جدول، وتغيير سجلّ،
   وحذف سجلّ. ويتأكّد أن حدّ الثلاثين ثانية يصل عبر المجمّع، وأن الرابطين يصلان إلى قاعدة واحدة. إن خاب شيء توقّف النشر والموقع على حاله.
6. **القاعدة تنام بعد خمس دقائق بلا طلب.** أوّل طلب بعدها ينتظرها حتى تستيقظ ولا يفشل.
7. لا تضع `?schema=public` في الرابطين: قد تكون الإضافات في مخطّط آخر، والهجرة تكتشف ذلك وترفض بوضوح.

**سجلّ GitHub Actions عام.** أوّل خطوة في كلّ مهمّة تلمس القاعدة (`pnpm deploy:mask`) تخفي المضيفين وكلمات السرّ من كلّ ما
بعدها، ولا رسالة من رسائلنا تذكرها. فلا تطبع رابطاً ولا اسم مضيف في خطوة جديدة.

## ٢. Cloudflare

### R2 — التخزين
أنشئ **حاويتين منفصلتين** ومفتاحَي API منفصلين:
- `…-images` لصور المنتجات ← `PRODUCT_S3_*` (endpoint: `https://<account-id>.r2.cloudflarestorage.com`، region: `auto`)
- `…-backups` للنسخ الاحتياطيّة ← `CODIQ_BACKUP_S3_*` — مفتاح لا يصل إليه الخادم أبداً. فيها تفريغ القاعدة والنسخة الثانية
  للصور (ق-431)، وكلاهما معمّى. لا تضع عليها قاعدة حذف تلقائيّ (Lifecycle): مدّة كلّ نسخة تقرّرها الشيفرة.

### Workers + Containers
- يتطلّب خطّة **Workers Paid**.
- الإعداد في `deploy/cloudflare/wrangler.jsonc`: نوع النسخة `basic` (¼ vCPU، 1 GiB)، حتى ٤ نسخ، والطلبات موزّعة على `INSTANCES=2`.
  ارفع إلى `standard-1` (½ vCPU، 4 GiB) حين يكبر الحمل.
- **الأسرار** تُضبط في **GitHub وحده** (ق-252): خطوة النشر في `deploy.yml` ترفع كلَّ سرٍّ مضبوط من جدول §٤ مع الإصدار
  نفسه (`wrangler deploy --secrets-file`، ق-257)، فلا حاجة إلى جهاز ولا إلى `wrangler secret put`. السرّ غير المضبوط
  لا يُرسَل، والمضبوط سابقاً يبقى.
  الـWorker يمرّر إلى الحاوية **فقط** الأسماء المدرجة في `PASSTHROUGH` داخل `src/index.ts`، وحارس
  `cloudflare:passthrough` في CI يُفشل البناء إن قرأ الخادم إعداداً لا تمرّره القائمة.
- **الإيقاظ الدوريّ:** Cron كلّ ٥ دقائق يطلب `/api/ready` من `instance-0`، فتبقى مستيقظة ويبقى عامل الإشعارات يعمل.
  باقي النسخ تنام بعد ١٥ دقيقة خمول وتستيقظ مع أوّل طلب (بداية باردة لثوانٍ).

### النطاق ونطاقات التجّار
1. انقل DNS نطاقك إلى Cloudflare.
2. في الـWorker: **Custom Domain** للنطاق الرئيسيّ، و**Route** `*.example.com/*` للنطاقات الفرعيّة للمتاجر.
3. **نطاقات التجّار الخاصّة** (`shop.merchant.com`): **Cloudflare for SaaS → Custom Hostnames**، والـfallback origin هو الـWorker.
   Cloudflare يصدر الشهادة لكلّ نطاق تلقائياً. المنصّة تحلّ المتجر من الـHost (`storeForHost`).
4. `CODIQ_TRUSTED_EDGE=cloudflare` مضبوط في `wrangler.jsonc`: عنوان الزائر يُقرأ من `CF-Connecting-IP`، وعليه تُبنى حدود المعدّل.
5. **الصور قريبة من الزائر (ق-430):** لا إعداد لها في اللوحة. الـWorker نفسه يحفظ يوماً، في أقرب مركز للزائر، كلّ ما يقول
   عنه الخادم `public, …, immutable` (صور المنتجات والبنرات والشعارات وملفّات الموقع المبصومة)، فلا تمرّ الصورة بالخادم
   مرّتين. **لا تنشئ Cache Rule**: الـWorker يعمل قبلها فلا أثر لها على ردوده. ولا يعمل الحفظ على عنوان `*.workers.dev`،
   فيُتحقَّق منه على النطاق: الطلب الثاني لصورة يعود بلا `x-request-id`.

### دخول السوق
برقم الهاتف وكلمة مرور (ق-٢٦١)، ولا مزوّد رسائل مطلوب. لكنّ **البريد شرطٌ للشراء**: رابط تأكيد البريد ورابط استعادة
كلمة المرور يُرسَلان بمزوّد البريد أدناه، ويُبنيان من `CODIQ_PUBLIC_BASE_URL` — بلا أحدهما لا يستطيع متسوّق جديد الشراء.

## ٣. البريد
استخدم **Resend** (`CODIQ_RESEND_API_KEY`) أو أيّ SMTP (`CODIQ_SMTP_*`)، وتحقّق من النطاق المرسِل (SPF/DKIM).
اختبر: `pnpm mail:probe`.
**مرسل ثانٍ** (ق-549، اختياريّ): إن رفض Resend رسالة أو لم يُجب خرجت من Cloudflare Email Service. فعّل فيه نطاق المرسِل، ثم ضع
`CODIQ_CF_MAIL_API_TOKEN` (صلاحيّة «Email Sending: Edit» وحدها) و`CODIQ_CF_MAIL_ACCOUNT_ID`، واختبره: `pnpm mail:probe -- --second`.
الرسائل التسويقيّة لا تخرج منه: شروطه تمنعها، فتنتظر Resend.
لتصل شكاوى البريد إلى «الرسائل»: أضف في Resend عنوان إشعار `<CODIQ_PUBLIC_BASE_URL>/api/webhooks/resend` للحدث `email.complained`، وضع سرّه في `CODIQ_RESEND_WEBHOOK_SECRET`.

## ٤. GitHub

### نسختان: تجريبيّة ورئيسيّة (ق-259)

النطاق (ق-260): الرئيسيّة `https://codiqos.com`، والتجريبيّة `https://staging.codiqos.com` — قيمة `CODIQ_PUBLIC_BASE_URL` في كلّ بيئة.

| | التجريبيّة (staging) | الرئيسيّة (production) |
|---|---|---|
| الفرع | `main` — ما دُمج وينتظر التجربة | `release` — ما وافق عليه المالك فقط |
| بيئة GitHub | `staging` | `production` |
| Neon | مشروع مستقلّ | مشروع مستقلّ |
| Worker | `codiq-staging` (حاوية واحدة) | `codiq` |
| النسخ الاحتياطيّ | لا | كلّ ٦ ساعات |
| حاوية الصور (R2) | `codiq-staging-images` | `codiq-images` (والنسخ في `codiq-backups`) |

**الموافقة = دمج `main` في `release`، ثمّ ضغطة النشر.** لا شيء يُنشر وحده (ق-450): النشر من **Actions ← deploy ← Run workflow**،
ويختار المالك الفرع: `main` للتجريبيّة أو `release` للرئيسيّة. ولا يُنشر إلّا commit اجتاز `ci`. والحارس `deploy:gates`
يُفشل CI إن صار للنشر أيّ تشغيل آخر أو وصل فرع ثالث.
البيئتان تحملان **أسماء الأسرار نفسها** في الجدول أدناه بقيم مختلفة (مشروع Neon لكلٍّ، ومفاتيح لكلٍّ — لا تشارك
`CODIQ_ENCRYPTION_KEY` ولا `SESSION_JWT_SECRET` بينهما). بيئة بلا أسرارها تُتخطّى ولا تُفشل.

### الأسرار

| النوع | الاسم | القيمة |
|---|---|---|
| Secret | `CODIQ_DB_URL_DIRECT` | رابط Neon المباشر كما نُسخ — للهجرات والنسخ والتعبئة وحدها؛ لا يصل إلى الخادم (ق-402) |
| Secret | `CODIQ_DB_URL_POOLED` | رابط Neon المجمّع (`-pooler`) كما نُسخ — يصير `CODIQ_POSTGRES_URL` على الدور `codiq_app` |
| Secret | `CODIQ_APP_DB_PASSWORD` | `openssl rand -base64 36` — كلمة سرّ الدور `codiq_app` الذي يتّصل به الخادم (ق-402). النشر ينشئ الدور ويمنحه صلاحيّاته بعد الهجرات، ويتوقّف قبلها إن غابت هذه الكلمة |
| Secret | `SESSION_JWT_SECRET` | `openssl rand -base64 48` |
| Secret | `PRODUCT_S3_ENDPOINT` · `…_BUCKET` · `…_ACCESS_KEY_ID` · `…_SECRET_ACCESS_KEY` | حاوية R2 للصور |
| Secret | `CODIQ_RESEND_API_KEY` · `CODIQ_MAIL_FROM` · `CODIQ_RESEND_WEBHOOK_SECRET` | البريد |
| Secret (الـWorker وحده) | `CODIQ_ALERT_EMAIL` | بريد من يُخبَر إن توقّفت المنصّة (ق-527). يحتاج `CODIQ_RESEND_API_KEY` و`CODIQ_MAIL_FROM` معه، وبدونه المراقب مطفأ |
| Secret (اختياريّ) | `SENTRY_DSN` · `CODIQ_OTEL_ENDPOINT` · `CODIQ_OTEL_HEADERS` · `CODIQ_OTEL_SAMPLE_RATIO` · `CODIQ_MAP_TILE_URL` · `CODIQ_PAYMENTS_PROVIDER` · `CODIQ_PHONE_CODES_PROVIDER` · `CODIQ_PAYMENTS_WEBHOOK_SECRET` · `CODIQ_PARTNER_APP_SECRET` · `CODIQ_CUSTOM_DOMAIN_TARGET` · `CODIQ_CF_SAAS_ZONE_ID` · `CODIQ_CF_SAAS_API_TOKEN` · `CODIQ_CF_MAIL_API_TOKEN` · `CODIQ_CF_MAIL_ACCOUNT_ID` | المراقبة والتتبّع (`docs/TRACING.md`) والخريطة والدفع والشريك ونطاقات التجّار (`docs/CUSTOM_DOMAINS.md`) ومرسل البريد الثاني |
| Secret | `CODIQ_ENCRYPTION_KEY` | `openssl rand -base64 48` — **لا تغيّره أبداً بعد الإطلاق** إلّا بالتدوير عبر `_PREVIOUS` |
| Secret | `CLOUDFLARE_API_TOKEN` | توكن بصلاحيّات Workers Scripts + Containers + Account |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | معرّف الحساب |
| Secret | `CODIQ_BACKUP_ENCRYPTION_KEY` | مفتاح النسخ — **احفظ نسخة خارج GitHub**؛ بدونه لا استعادة |
| Secret | `CODIQ_BACKUP_S3_ENDPOINT` · `…_BUCKET` · `…_ACCESS_KEY_ID` · `…_SECRET_ACCESS_KEY` | حاوية R2 للنسخ: القاعدة والصور |
| Secret (التجريبيّة فقط) | `CODIQ_ALLOW_TEST_SWITCHES` | `true` فقط إن أردت على التجريبيّة مفتاح اختبار (`CODIQ_PAYMENTS_PROVIDER=fake` مثلاً): الخادم **يرفض الإقلاع** بمفتاح اختبار في الإنتاج بدونه. لا تضعه في `production` أبداً |
| Secret (التجريبيّة فقط) | `CODIQ_STAGING_PASSWORD` · `CODIQ_STAGING_OWNER_EMAIL` · `CODIQ_STAGING_OWNER_PASSWORD` | لتعبئة الموقع التجريبي (ق-554): كلمة سرّ التجّار والزبائن التجريبيّين، وبريد المالك فيه وكلمة سرّه — ١٢ خانة فأكثر، والكلمتان مختلفتان |
| Secret (التجريبيّة فقط) | `CODIQ_STAGING_DATABASE` | قاعدة الموقع التجريبي: المضيف ثم `/` ثم اسم القاعدة، كما في رابطه (بـ`-pooler` أو بلاها) — لا تُكتب التعبئة إلا إليها. سرّ لا متغيّر، لأن المتغيّرات تظهر في السجلّ العام. لا تضعه في `production` أبداً |
| Variable | `CODIQ_PUBLIC_BASE_URL` | `https://example.com` — لفحص ما بعد النشر |
| Variable | `PG_MAJOR` | إصدار Postgres في Neon (افتراضيّ `17`) |

- ضعها في كلّ من البيئتين `staging` و`production`. «Required reviewers» على `production` تضيف موافقة ثانية قبل كلّ نشر إن أردت.
- **حماية الفروع:** `main` و`release` — طلب دمج إلزاميّ، و`ci / integration` فحص حاجب، ولا دفع قسريّ.
- **المسار:** دفع إلى `main` ← CI ← ضغطة المالك ← التجريبيّة · الموافقة: دمج `main` في `release` ← CI ← ضغطة المالك ← الرئيسيّة (هجرات ← فحص حساب الخادم ← بناء الصورة ← نشر ← فحص `/api/ready`).
- **قالب:** Settings → General → ✓ *Template repository*.

### تعبئة الموقع التجريبي (ق-554)

بعد أوّل نشر للتجريبيّة: **Actions ← staging data ← Run workflow** على الفرع `main` (أو `pnpm staging:seed` من جهازك بالإعدادات نفسها).
يكتب خمسة تجّار مختلفين بمنتجاتهم وصورهم وزبائنهم وطلباتهم، ويُنشئ حساب المالك إن لم يكن في القاعدة مالك، ويُظهر السوق.

| المتجر | ما يُجرَّب به | دخول التاجر |
|---|---|---|
| `/store/demo-azya` | طلبات بكلّ حالاتها، موظّفة، مندوب، كوبون `WELCOME10`، موثّق وفي السوق | `07400000001` |
| `/store/demo-tech` | أعلى باقة، البصرة، موثّق وفي السوق | `07400000002` |
| `/store/demo-mouna` | استلام من المحلّ، وطلبه لدخول السوق ينتظر المالك | `07400000003` |
| `/store/demo-hadaya` | متجر بيومه الأول، بالشهر المجّاني | `07400000004` |
| `demo-kutub` | طلب تسجيل ينتظر قبول المالك | — |

الزبونة `07400000101` والزبون `07400000102` يدخلان في المتجرين الأوّلين. كلمة السرّ واحدة للجميع: المكتوبة في الإعدادات.
الضغط مرّة ثانية لا يكرّر شيئاً ولا يمسّ ما جُرّب باليد، ويضبط كلمات السرّ على ما في الإعدادات. وهو غير نسخة العرض (`demo:seed`): تلك تُغلق لوحة المالك وتفرّغ قاعدتها.

> **لكلّ إصدار:** [`LAUNCH_CHECKLIST.md`](./LAUNCH_CHECKLIST.md) — ما يُتحقَّق منه قبل النشر، وكيف يُتراجع عنه.

## ٥. أوّل تشغيل

```bash
# من جهازك، مرّة واحدة، على قاعدة الإنتاج:
CODIQ_POSTGRES_URL_UNPOOLED="<direct url>" CODIQ_POSTGRES_URL="<direct url>" \
CODIQ_ENCRYPTION_KEY="<…>" SESSION_JWT_SECRET="<…>" NODE_ENV=production pnpm owner:create
```
ثمّ ادخل `/platform/dashboard`، فعّل المصادقة الثنائيّة، واضبط الخطط ووضع التسجيل.

## ٦. ما يجب معرفته عن التوسّع

- كلّ نسخة تشغّل عامل إشعارات خاصّاً بها؛ هذا آمن (المطالبة بالصفوف بـ`claimToken`) لكنّه يكرّر الاستعلامات. عند ٤ نسخ أو أكثر،
  اضبط `CODIQ_NOTIFICATIONS_WORKER=off` للنسخ الإضافيّة أو افصل العامل كخدمة.
- عدّاد الزيارات وحدّ معدّل نبضة الزيارة في ذاكرة كلّ نسخة — مقصود (تقريبيّ، ويُفرَّغ عند الإيقاف).
- حدود المعدّل الحسّاسة (الدخول، الشراء) في القاعدة ومشتركة بين النسخ.
- اتصالات القاعدة = عدد النسخ × ١٠ عبر المجمّع. أصغر حاسبة في Neon (0.25 CU) تقبل نحو مئة معاملة معاً لحساب واحد، وما زاد ينتظر دوره.

## ٧. ما فُحص وما ينتظر أوّل نشر

| | |
|---|---|
| ✅ | خطوات القاعدة في `deploy.yml` كما كُتبت، بالأسرار التي تعطيها لكلّ خطوة وحدها: الهجرات كلّها بمالك ليس superuser، ثم دخول الخادم عبر PgBouncer بإعدادات Neon نفسها (`pnpm deploy:database`، يعمل في CI) |
| ✅ | قاعدة تستيقظ في سبع ثوانٍ: أوّل طلب ينتظرها وينجح، وبلا إعداداتنا يفشل |
| ✅ | صورة Docker تُبنى وتعمل: `/api/health` و`/api/ready` و`/` تجيب 200، والعامل يبدأ، والإيقاف نظيف |
| ✅ | الـWorker يجتاز فحص الأنواع و`wrangler deploy --dry-run` يحزمه |
| ⏳ | نشر حقيقيّ على Neon وCloudflare — ينتظر كلمة المالك |
