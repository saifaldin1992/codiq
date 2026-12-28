# وثائق Codiq — من أين تبدأ

المرحلة 26 تشترط أن «يفهم مطوّرٌ جديد النظام دون ذاكرة أحد». هذه الصفحة خريطة ذلك: لكلّ موضوع من
الأحد عشر الذي تطلبه الخطّة وثيقةٌ تجيب عنه، وما وُسم «مولَّد» يُكتب من الشيفرة ويفشل CI إن تأخّر.

## اقرأ أوّلاً، بهذا الترتيب

1. [`PROJECT_STATE.md`](PROJECT_STATE.md) — أين المشروع اليوم، وآخر قرار.
2. [`OPERATING_GUIDE.md`](OPERATING_GUIDE.md) — كيف يُعمل هنا: ما يحتاج المالك وما لا يحتاجه.
3. [`ARCHITECTURE.md`](ARCHITECTURE.md) ثمّ [`CODE_MAP.md`](CODE_MAP.md) (مولَّد) — كيف يعمل، وأين كلّ شيء.
4. [`CONVENTIONS.md`](CONVENTIONS.md) — القواعد المكتوبة: تسمية، أخطاء، اختبارات، هجرات.

## المواضيع الأحد عشر

| الموضوع | الوثيقة |
|---|---|
| المعمارية | [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`master/02_MASTER_TECHNICAL_ARCHITECTURE.md`](master/02_MASTER_TECHNICAL_ARCHITECTURE.md) · قرارات المعمارية في [`adr/`](adr/) |
| قاعدة البيانات | [`reference/DATABASE.md`](reference/DATABASE.md) (مولَّد) · [`PERF_KEYSET_INDEXES.md`](PERF_KEYSET_INDEXES.md) · عزل المتاجر [`adr/ADR-007-store-separation-cells.md`](adr/ADR-007-store-separation-cells.md) |
| الواجهة البرمجيّة (API) | [`openapi.json`](openapi.json) (مولَّد) · [`API_VERSIONING.md`](API_VERSIONING.md) · [`API_KEYS.md`](API_KEYS.md) · [`WEBHOOKS.md`](WEBHOOKS.md) |
| الصلاحيّات | [`reference/PERMISSIONS.md`](reference/PERMISSIONS.md) (مولَّد) · [`adr/ADR-003-staff-identity-permissions-navigation.md`](adr/ADR-003-staff-identity-permissions-navigation.md) |
| النشر | [`DEPLOY_SUPABASE_CLOUDFLARE.md`](DEPLOY_SUPABASE_CLOUDFLARE.md) · [`LAUNCH_CHECKLIST.md`](LAUNCH_CHECKLIST.md) · [`CUSTOM_DOMAINS.md`](CUSTOM_DOMAINS.md) |
| البيئات | [`DEVELOPMENT_ENVIRONMENT.md`](DEVELOPMENT_ENVIRONMENT.md) · `pnpm env:check` يقرأ متغيّرات البيئة ويقول ما ينقص · [`INTEGRATIONS.md`](INTEGRATIONS.md) (كلّ متغيّر خارجيّ) |
| الاختبار | [`TESTING.md`](TESTING.md) · [`GUARDS_AND_RATCHETS.md`](GUARDS_AND_RATCHETS.md) · [`CI_VALIDATION.md`](CI_VALIDATION.md) |
| نظام التصميم | [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) · [`adr/ADR-008-astryx-design-system.md`](adr/ADR-008-astryx-design-system.md) · [`brand/`](brand/) |
| التكاملات | [`INTEGRATIONS.md`](INTEGRATIONS.md) · [`TRACING.md`](TRACING.md) |
| النسخ الاحتياطيّ والاستعادة | [`DISASTER_RECOVERY.md`](DISASTER_RECOVERY.md) · [`LOAD_TEST_2026-12.md`](LOAD_TEST_2026-12.md) |
| دليل المطوّر | هذه الصفحة · [`CONVENTIONS.md`](CONVENTIONS.md) · [`DEBUGGING.md`](DEBUGGING.md) (مولَّد) · [`PROJECT_ENGINEERING_PRINCIPLES.md`](PROJECT_ENGINEERING_PRINCIPLES.md) |

## القرارات والتاريخ

- [`DECISIONS_LEDGER.md`](DECISIONS_LEDGER.md) — كلّ قرار بمعرّف ثابت (ق-NN). القرار يُغيَّر بسطرٍ جديد لا بتعديل القديم.
- [`CODIQ_FULL_PLAN_26_PHASES.md`](history/CODIQ_FULL_PLAN_26_PHASES.md) · [`PHASES.md`](PHASES.md) — الخطّة الأولى ومراحلها، تاريخ لا ترتيب عمل.
- [`BACKLOG.md`](BACKLOG.md) — ما ينتظر. تقارير المراجعة والتدقيق في `AUDIT_*` و`SECURITY_REVIEW_*` و[`review/`](review/).
- [`history/`](history/) — وثائق انتهى دورها، محفوظة لا مرجِع. ومنها الخطط القديمة الخمس: المراحل الـ26، والمرحلة 27، وقوائم اللوحة، وإعادة بناء المتجر واللوحة، والسوق (ق-556). السجل وملفات الهجرات تذكرها بأسمائها.

## المولَّد وكيف يبقى صحيحاً

| الملفّ | يكتبه | يفحصه في CI |
|---|---|---|
| `CODE_MAP.md` | `pnpm code:map` | `pnpm code:map:check` |
| `DEBUGGING.md` | `pnpm debug:index` | `pnpm debug:index:check` |
| `reference/PERMISSIONS.md` و`reference/DATABASE.md` | `pnpm reference:docs` | `pnpm reference:docs:check` |
| `openapi.json` | `pnpm openapi:generate` | فحص العقد في حزمة التكامل |
| ملفّات `README.md` في الوحدات | `pnpm module:readmes` | `pnpm module:readmes:check` |
