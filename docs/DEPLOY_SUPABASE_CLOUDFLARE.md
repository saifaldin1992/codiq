# النشر: Supabase + Cloudflare + GitHub

```
المتصفّح ──► Cloudflare (DNS · CDN · WAF · نطاقات التجّار)
                 │
                 ▼
          Worker  (deploy/cloudflare/src/index.ts)
                 │  يوزّع الطلبات على INSTANCES نسخة
                 ▼
          Cloudflare Container  ← صورة Dockerfile في جذر المستودع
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

## ٢. Cloudflare

### R2 — التخزين
أنشئ **حاويتين منفصلتين** ومفتاحَي API منفصلين:
- `…-images` لصور المنتجات ← `PRODUCT_S3_*` (endpoint: `https://<account-id>.r2.cloudflarestorage.com`، region: `auto`)
- `…-backups` للنسخ الاحتياطيّة ← `CODIQ_BACKUP_S3_*` — مفتاح لا يصل إليه الخادم أبداً.

### Workers + Containers
- يتطلّب خطّة **Workers Paid**.
- الإعداد في `deploy/cloudflare/wrangler.jsonc`: نوع النسخة `basic` (¼ vCPU، 1 GiB)، حتى ٤ نسخ، والطلبات موزّعة على `INSTANCES=2`.
  ارفع إلى `standard-1` (½ vCPU، 4 GiB) حين يكبر الحمل.
- **الأسرار** تُضبط في **GitHub وحده** (ق-252): خطوة «Copy runtime secrets to the Worker» في `deploy.yml` تنسخ إلى
  الـWorker في كلّ نشر كلَّ سرٍّ مضبوط من جدول §٤، فلا حاجة إلى جهاز ولا إلى `wrangler secret put`. السرّ غير المضبوط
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
5. **التخزين المؤقّت:** قراءات المتجر العامّة ترسل `s-maxage=60` (و`30` لإعدادات المتجر). فعّل في Cloudflare **Cache Rule**:
   «Eligible for cache» على `/api/store/*` مع احترام `Cache-Control` من الأصل. بدونها لا يخزّن Cloudflare ردود JSON.

### ⚠️ رموز دخول السوق
لا يوجد بعد مزوّد SMS/واتساب لإرسال رموز الدخول (`otp.service.ts`): في الإنتاج يجيب دخول متسوّق السوق 503 حتى
يُختار مزوّد ويُربط. الشراء من واجهة المتجر نفسه (ضيفاً) لا يحتاجه.

## ٣. البريد
Cloudflare لا يرسل بريد التطبيق ولا Supabase. استخدم **Resend** (`CODIQ_RESEND_API_KEY`) أو أيّ SMTP (`CODIQ_SMTP_*`)،
وتحقّق من النطاق المرسِل (SPF/DKIM). اختبر: `pnpm mail:probe`.

## ٤. GitHub

| النوع | الاسم | القيمة |
|---|---|---|
| Secret | `SUPABASE_DB_URL_DIRECT` | رابط Supabase المباشر (5432) — للهجرات والنسخ، ويُنسخ إلى الـWorker كـ`CODIQ_POSTGRES_URL_UNPOOLED` |
| Secret | `SUPABASE_DB_URL_POOLED` | رابط الـpooler (6543) مع `?pgbouncer=true&connection_limit=5` — يصير `CODIQ_POSTGRES_URL` |
| Secret | `SESSION_JWT_SECRET` | `openssl rand -base64 48` |
| Secret | `PRODUCT_S3_ENDPOINT` · `…_BUCKET` · `…_ACCESS_KEY_ID` · `…_SECRET_ACCESS_KEY` | حاوية R2 للصور |
| Secret | `CODIQ_RESEND_API_KEY` · `CODIQ_MAIL_FROM` · `CODIQ_RESEND_WEBHOOK_SECRET` | البريد |
| Secret (اختياريّ) | `SENTRY_DSN` · `CODIQ_MAP_TILE_URL` · `CODIQ_PAYMENTS_PROVIDER` · `CODIQ_PAYMENTS_WEBHOOK_SECRET` · `CODIQ_PARTNER_APP_SECRET` | المراقبة والخريطة والدفع والشريك |
| Secret | `CODIQ_ENCRYPTION_KEY` | `openssl rand -base64 48` — **لا تغيّره أبداً بعد الإطلاق** إلّا بالتدوير عبر `_PREVIOUS` |
| Secret | `CLOUDFLARE_API_TOKEN` | توكن بصلاحيّات Workers Scripts + Containers + Account |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | معرّف الحساب |
| Secret | `CODIQ_BACKUP_ENCRYPTION_KEY` | مفتاح النسخ — **احفظ نسخة خارج GitHub**؛ بدونه لا استعادة |
| Secret | `CODIQ_BACKUP_S3_ENDPOINT` · `…_BUCKET` · `…_ACCESS_KEY_ID` · `…_SECRET_ACCESS_KEY` | حاوية R2 للنسخ |
| Variable | `CODIQ_PUBLIC_BASE_URL` | `https://example.com` — لفحص ما بعد النشر |
| Variable | `PG_MAJOR` | إصدار Postgres في Supabase (افتراضيّ `17`) |

- ضعها في **Environment** اسمه `production`، وفعّل عليه «Required reviewers» إن أردت موافقة يدويّة قبل كلّ نشر.
- **حماية الفروع:** `main` و`release` — طلب دمج إلزاميّ، و`ci / integration` فحص حاجب، ولا دفع قسريّ.
- **المسار:** دمج في `main` ← CI · دمج `main` في `release` ← CI ثمّ `deploy` تلقائياً (هجرات ← بناء الصورة ← نشر ← فحص `/api/ready`).
- **قالب:** Settings → General → ✓ *Template repository*.

## ٤ب. نقل بيانات الإنتاج القديمة من Neon (ق-252، قرار المالك: تُنقل)

مرّة واحدة، **قبل أوّل نشر**، من GitHub: **Actions ← migrate-from-neon ← Run workflow**.

1. في بيئة `production` أضف السرّ `NEON_DATABASE_URL`: رابط Neon **المباشر** (المضيف بلا `-pooler`).
   و`SUPABASE_DB_URL_DIRECT` يجب أن يكون نصّ **Session pooler** (المنفذ 5432) — خوادم GitHub بلا IPv6، والمضيف
   `db.<ref>.supabase.co` يحتاجه.
2. شغّله بـ`mode = check`: يقرأ الطرفين ولا يكتب — إصدار كلّ خادم، وعدد الهجرات والجداول، والإضافات.
3. ثمّ بـ`mode = copy`: يرفض إن كان في Supabase جدول واحد، ينسخ `public` كاملاً، ثمّ يقارن عدد صفوف **كلّ جدول**
   في الطرفين ويفشل إن اختلف واحد. (جُرِّب محليّاً: ١٣٢ جدولاً و٦٨٦ صفّاً، تطابقت كلّها، و`migrate deploy` بعدها لم
   يجد ما يطبّقه.)
4. **`CODIQ_ENCRYPTION_KEY` يجب أن يكون القيمة القديمة نفسها** (من متغيّرات Railway): أسرار المصادقة الثنائيّة في هذه
   الصفوف معمّاة بها. `SESSION_JWT_SECRET` يُولَّد جديداً — كلّ من كان داخلاً يدخل من جديد، لا أكثر.
5. أوّل نشر بعدها يطبّق الهجرات الجديدة فوق البيانات المنقولة — المسار الذي يتمرّن عليه CI في كلّ تشغيل.
6. **صور المنتجات** في حاوية التخزين القديمة لا تُنقل مع القاعدة: انسخها إلى حاوية R2 الجديدة بالمفاتيح نفسها، أو
   ارفعها من جديد (آخر قياس: صورة واحدة).
7. بعد التحقّق: احذف السرّ `NEON_DATABASE_URL`، ثمّ مشروع Neon.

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
