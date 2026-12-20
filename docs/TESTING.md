# الاختبار في Codiq

**القاعدة الأولى:** كلّ إصلاحٍ يأتي باختبارٍ رُئي يفشل قبل التغيير وينجح بعده. اختبارٌ لم يُرَ فاشلاً لا يُثبت
أنّه يختبر شيئاً.

## الأنواع الأربعة

كلّ ملفّ في `phase1-backend/tests/` يحمل نوعه في اسمه، ولكلّ ملفّ سكربت في `package.json`.

| النوع | لاحقة الملفّ | السكربت | ما يختبره |
|---|---|---|---|
| تكامل | `.integration.mjs` | `pnpm <اسم>:test` | الخادم الحقيقيّ على قاعدة PostgreSQL حقيقيّة، عبر HTTP. هذا جسم الاختبارات. |
| متصفّح | `.browser-acceptance.mjs` | `pnpm <اسم>:browser` | رحلة مستخدم كاملة في Chromium على التطبيق المبنيّ. |
| وحدة | `.unit.mjs` / `.unit.ts` | `pnpm <اسم>:unit` | دالّة واحدة بلا قاعدة ولا شبكة. |
| حارس | `.guard.mjs` | `pnpm <اسم>:guard` | قاعدة على الشيفرة نفسها (ألوان، أحجام، ترجمة، أمن، أداء). قائمتها ومعنى كلّ واحد في [`GUARDS_AND_RATCHETS.md`](GUARDS_AND_RATCHETS.md). |

الحرّاس أنواع: «جدار» يرفض أيّ مخالفة، و«سقّاطة» (ratchet) تحفظ عدد الدَّين القديم وتسمح له بالنزول فقط.
**لا يُرفع سقف سقّاطة ولا ميزانيّة**: يُصلَح الكود.

## التشغيل محلّيّاً (لينكس أو ماك)

```bash
# قاعدة اختبار منفصلة — حارس القاعدة يرفض أيّ اسم لا يحوي test أو development أو phase
createdb codiq_local_test
export CODIQ_TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/codiq_local_test
export DATABASE_URL=$CODIQ_TEST_DATABASE_URL CODIQ_POSTGRES_URL=$CODIQ_TEST_DATABASE_URL
export CODIQ_POSTGRES_URL_UNPOOLED=$CODIQ_TEST_DATABASE_URL
export SESSION_JWT_SECRET=local-test-secret-not-for-production
export CODIQ_PRODUCTION_DATABASE_URL=postgresql://x:x@production-forbidden.invalid:5432/x
pnpm phase1:db:migrate          # الهجرات على قاعدة الاختبار
pnpm build                      # حزم المتصفّح تختبر التطبيق المبنيّ
pnpm plan-switches:test         # أيّ :test أو :browser أو :guard
```

على ويندوز: [`DEVELOPMENT_ENVIRONMENT.md`](DEVELOPMENT_ENVIRONMENT.md)، ودروسه الاثنا عشر تنطبق على كلّ نظام.

**الأمان:** `tests/helpers/test-database-guard.ts` يرفض الاتّصال إن كان عنوان قاعدة الاختبار على مضيف
الإنتاج نفسه، أو بلا علامة اختبار في اسمه. **لا يُشغَّل أيّ سكربت على الإنتاج.**

## كيف يُكتب اختبار جديد

- **ابدأ من المساعدات** في `tests/helpers/`: `startWebServer` و`testDatabase` (خادم وقاعدة)، و`registerMerchantDirect`
  و`merchantWithListedStore` (تاجر ومتجر جاهزان)، و`signInMerchantOnPage` (دخول في المتصفّح)، و`killTree` (إيقاف
  ما شغّلته — لا `child.kill()`).
- **منفذ ثابت فريد لكلّ حزمة** (`startWebServer({ port })`)، فلا تتصادم حزمتان.
- **المتصفّح يستهدف `data-testid`** لا النصّ المرئيّ، ويتحقّق من القيمة داخل العنصر المقصود.
- **عند الفشل التقط الدليل**: عنوان الصفحة ونصوص `role="alert"` ولقطة كاملة (نمط `phase20b.browser-acceptance.mjs`).
- **العزل بين متجرين** يُختبر في كلّ ميزة تحمل `storeId`: متجر لا يرى صفوف غيره ولا يعدّلها.
- **سجّل السكربت** في `package.json` وأضف خطوته في `.github/workflows/ci.yml` في الوظيفة المناسبة.

## في CI

| الوظيفة | ماذا تشغّل |
|---|---|
| `ci / integration` | الحرّاس، فحص الأنواع، الهجرات وتجربة التراجع، كلّ حزم التكامل والوحدة، ثمّ التغطية |
| `ci / browser acceptance` | يبني التطبيق ويشغّل حزم المتصفّح |
| `ci / container image` | يبني صورة الحاوية |
| `codeql` | تحليل أمنيّ للشيفرة |
| `deploy` | النشر على main بعد ما سبق |

التغطية: `pnpm coverage:check` يجمع تغطية حزم التكامل ويرفض ما دون ٩٠٪ أسطراً و٩٠٪ دوالّ و٨٠٪ فروعاً
(العتبات في السكربت نفسه في `package.json`).
