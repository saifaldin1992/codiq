# النشر: Supabase + Cloudflare + GitHub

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
   Supabase Postgres     Cloudflare R2 (صور المنتجات · والنسخ الاحتياطيّة في حاوية منفصلة)

GitHub Actions:  ci  ──(نجح على release)──►  deploy: هجرات Supabase ثمّ wrangler deploy
                 backup: كلّ ٦ ساعات، تفريغ مُعمّى إلى R2
```

---

## ١. Supabase — قاعدة البيانات

1. أنشئ مشروعاً. اختر أقرب منطقة لمستخدميك (للعراق: أوروبا الوسطى عادةً هي الأقرب بين مناطق Supabase — راجع القائمة عند الإنشاء).
2. **الخطّة:** Pro للإنتاج. المجانيّة تُوقف المشروع بعد أسبوع بلا نشاط.
3. من **Connect** خذ رابطين:
   - **Transaction pooler** (المنفذ `6543`) ← `CODIQ_POSTGRES_URL` — أضِف في آخره `?pgbouncer=true&connection_limit=5&sslmode=require`
   - **Direct / Session** (المنفذ `5432`) ← `CODIQ_POSTGRES_URL_UNPOOLED` وسرّ GitHub `SUPABASE_DB_URL_DIRECT` — وفي آخره `?sslmode=require`
     (بلا `sslmode` يعدّ فحص البيئة الاتّصالَ بلا تشفير ويُبلغ عنه)
4. ⚠️ **لا تضع `?schema=public` في الرابطين.** Supabase يضع الإضافات (`pg_trgm`، `btree_gist`) في مخطّط `extensions`،
   و`schema=public` يُخفيها عن الهجرات فيفشل فهرس البحث. سكربت الهجرة يكتشف هذه الحالة الآن ويرفض بوضوح مع طريقة الإصلاح.
   *(اختُبر: نفس الإعداد بلا `schema` يهاجر كاملاً وتنجح اختبارات البحث العربيّ والعزل.)*
5. لا تستخدم Supabase Auth ولا الوصول المباشر من المتصفّح (PostgREST): الخادم هو صاحب القرار، والهويّات مبنيّة داخل المنصّة.
6. ⚠️ **أغلق واجهة البيانات (ق-258):** Settings → API → **Exposed schemas**: احذف `public`. الهجرة `close_supabase_data_api`
   تسحب منح `anon` و`authenticated` على كلّ الجداول، لكنّ إغلاق الواجهة نفسها إعداد في المشروع لا في القاعدة.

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

### النسخة الأسبوعيّة خارج Cloudflare (ق-556، اختياريّة)
في Supabase، بخطّة Pro (المجّانيّة ترفض ملفّاً فوق 50 ميغابايت):
1. **Storage ← New bucket**: حاوية **خاصّة** (لا Public)، مثل `codiq-weekly`.
2. **Storage ← Settings**: ارفع *Global file size limit* فوق حجم تفريغ القاعدة، إلى 5 غيغابايت مثلاً.
3. من إعدادات S3 في Storage: فعّل الاتّصال، وخذ العنوان (`https://<ref>.storage.supabase.co/storage/v1/s3`) والمنطقة، وأنشئ مفتاح دخول.
   هذا المفتاح يصل إلى كلّ حاويات المشروع، فمكانه أسرار GitHub وحدها.
4. ضع الخمسة في بيئة `production`، ثمّ **Actions ← offsite backup ← Run workflow** مرّة، واقرأ أنّها نجحت.

## ٣. البريد
استخدم **Resend** (`CODIQ_RESEND_API_KEY`) أو أيّ SMTP (`CODIQ_SMTP_*`)، وتحقّق من النطاق المرسِل (SPF/DKIM).
اختبر: `pnpm mail:probe`.
**مرسل ثانٍ** (ق-549، اختياريّ): إن رفض Resend رسالة أو لم يُجب خرجت من Cloudflare Email Service. فعّل فيه نطاق المرسِل، ثم ضع
`CODIQ_CF_MAIL_API_TOKEN` (صلاحيّة «Email Sending: Edit» وحدها) و`CODIQ_CF_MAIL_ACCOUNT_ID`، واختبره: `pnpm mail:probe -- --second`.
الرسائل التسويقيّة لا تخرج منه: شروطه تمنعها، فتنتظر Resend.
لتصل شكاوى البريد إلى «الرسائل»: أضف في Resend عنوان إشعار `<CODIQ_PUBLIC_BASE_URL>/api/webhooks/resend` للحدث `email.complained`، وضع سرّه في `CODIQ_RESEND_WEBHOOK_SECRET`.

## ٤. GitHub

### نسختان: تجريبيّة ورئيسيّة (ق-259)

الحساب: Cloudflare‏ `Codiqos.iq` (النطاق مسجّل فيه، والبريد الوارد يُحوَّل منه، وحاويات R2 فيه). النطاق (ق-260): الرئيسيّة `https://codiqos.com`، والتجريبيّة `https://staging.codiqos.com` — قيمة `CODIQ_PUBLIC_BASE_URL` في كلّ بيئة.

| | التجريبيّة (staging) | الرئيسيّة (production) |
|---|---|---|
| الفرع | `main` — ما دُمج وينتظر التجربة | `release` — ما وافق عليه المالك فقط |
| بيئة GitHub | `staging` | `production` |
| Supabase | مشروع `codiq-staging` (المجّانيّة تكفي) | مشروع `codiq` |
| Worker | `codiq-staging` (حاوية واحدة) | `codiq` |
| النسخ الاحتياطيّ | لا | كلّ ٦ ساعات |
| حاوية الصور (R2) | `codiq-staging-images` | `codiq-images` (والنسخ في `codiq-backups`) |
| الحالة (2026-12-03) | قاعدة مهاجَرة (113) وواجهة البيانات مغلقة · لم يُنشر | قاعدة مهاجَرة (113) وواجهة البيانات مغلقة · لم يُنشر |

**الموافقة = دمج `main` في `release`، ثمّ ضغطة النشر.** لا شيء يُنشر وحده (ق-450): النشر من **Actions ← deploy ← Run workflow**،
ويختار المالك الفرع: `main` للتجريبيّة أو `release` للرئيسيّة. ولا يُنشر إلّا commit اجتاز `ci`. والحارس `deploy:gates`
يُفشل CI إن صار للنشر أيّ تشغيل آخر أو وصل فرع ثالث.
البيئتان تحملان **أسماء الأسرار نفسها** في الجدول أدناه بقيم مختلفة (مشروع Supabase لكلٍّ، ومفاتيح لكلٍّ — لا تشارك
`CODIQ_ENCRYPTION_KEY` ولا `SESSION_JWT_SECRET` بينهما). بيئة بلا أسرارها تُتخطّى ولا تُفشل.

### الأسرار

| النوع | الاسم | القيمة |
|---|---|---|
| Secret | `SUPABASE_DB_URL_DIRECT` | رابط Supabase المباشر (5432) — للهجرات والنسخ وحدها؛ لا يصل إلى الخادم (ق-402) |
| Secret | `SUPABASE_DB_URL_POOLED` | رابط الـpooler (6543) مع `?pgbouncer=true&connection_limit=5` — يصير `CODIQ_POSTGRES_URL` على الدور `codiq_app` |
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
| Secret (اختياري) | `CODIQ_OFFSITE_S3_ENDPOINT` · `…_REGION` · `…_BUCKET` · `…_ACCESS_KEY_ID` · `…_SECRET_ACCESS_KEY` | النسخة الأسبوعيّة خارج Cloudflare (ق-556): الخمسة معاً أو لا شيء |
| Secret (التجريبيّة فقط) | `CODIQ_ALLOW_TEST_SWITCHES` | `true` فقط إن أردت على التجريبيّة مفتاح اختبار (`CODIQ_PAYMENTS_PROVIDER=fake` مثلاً): الخادم **يرفض الإقلاع** بمفتاح اختبار في الإنتاج بدونه. لا تضعه في `production` أبداً |
| Secret (التجريبيّة فقط) | `CODIQ_STAGING_PASSWORD` · `CODIQ_STAGING_OWNER_EMAIL` · `CODIQ_STAGING_OWNER_PASSWORD` | لتعبئة الموقع التجريبي (ق-554): كلمة سرّ التجّار والزبائن التجريبيّين، وبريد المالك فيه وكلمة سرّه — ١٢ خانة فأكثر، والكلمتان مختلفتان |
| Variable (التجريبيّة فقط) | `CODIQ_STAGING_DATABASE` | رمز مشروع Supabase التجريبي (الحروف بين `db.` و`.supabase.co` في رابطه) — لا تُكتب التعبئة إلا إليه. لا تضعه في `production` أبداً |
| Variable | `CODIQ_PUBLIC_BASE_URL` | `https://example.com` — لفحص ما بعد النشر |
| Variable | `PG_MAJOR` | إصدار Postgres في Supabase (افتراضيّ `17`) |

- ضعها في كلّ من البيئتين `staging` و`production`. «Required reviewers» على `production` تضيف موافقة ثانية قبل كلّ نشر إن أردت.
- **حماية الفروع:** `main` و`release` — طلب دمج إلزاميّ، و`ci / integration` فحص حاجب، ولا دفع قسريّ.
- **المسار:** دفع إلى `main` ← CI ← ضغطة المالك ← التجريبيّة · الموافقة: دمج `main` في `release` ← CI ← ضغطة المالك ← الرئيسيّة (هجرات ← بناء الصورة ← نشر ← فحص `/api/ready`).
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
- اتصالات القاعدة = عدد النسخ × `connection_limit`. راقبها مقابل حدّ خطّتك في Supabase.

## ٧. ما تحقّقتُ منه وما لم أتحقّق منه (2026-11-20)

| | |
|---|---|
| ✅ | الهجرات الـ84 والبحث والعزل على قاعدة بشكل Supabase (الإضافات في `extensions`) |
| ✅ | صورة Docker تُبنى وتعمل: `/api/health` و`/api/ready` و`/` تجيب 200، العامل يبدأ، الإيقاف نظيف |
| ✅ | الـWorker يجتاز فحص الأنواع و`wrangler deploy --dry-run` يحزمه (57 KB) |
| ✅ | واجهة `@cloudflare/containers@0.3.7` ومخطّط `wrangler@4.165.0` قُرئا من الحزم المنشورة نفسها |
| ⏳ | نشر حقيقيّ على Cloudflare وSupabase — يحتاج حساباتك وأسرارك |
| ⏳ | صورة `slim` (الإنتاجيّة) — بُنيت محلياً على `node:22-bookworm` لأنّ مرايا Debian محجوبة في بيئة الاختبار؛ على GitHub تعمل خطوة `apt` عادةً |
