# نظام التصميم

Codiq مبنيّة على React 19 وTailwind 4 ومكوّنات Radix، بثلاث طبقات ألوان: ألوان المنصّة للوحات، ولون كلّ متجر
لواجهته، ووضع ليليّ يُشتقّ من النهار. هويّة المنصّة «نبض» (دليل الهويّة 1.3،
ق-406 وق-485): **Vazirmatn** للكلام بأوزان 400 و600 و700، و**Beiruti** 800 للعناوين والأرقام الكبيرة
(`font-display`)، مستضافان من المنصّة نفسها. وخطّ كلّ متجر من اختيار صاحبه.

## الألوان أدوار لا قيم

**المصدر:** أعلى [`client/src/index.css`](../client/src/index.css)، وفيه شرح كلّ دور. المكوّن يسمّي **الدور**:

| بدل | اكتب |
|---|---|
| `text-[#1450FF]` | `text-codiq-accent` |
| `bg-[#FFF0F1]` | `bg-codiq-danger-soft` |
| `bg-white` لبطاقة | `bg-codiq-surface` |
| `text-[var(--codiq-accent)]` | `text-codiq-accent` (الصيغة الطويلة مرفوضة) |

**الأدوار الرئيسيّة:**
- **الأسطح:** `canvas` (الصفحة) و`surface` (البطاقة) و`surface-sunken` (بئر داخل بطاقة).
- **النصّ:** `text` و`text-secondary` (تسميات الحقول) و`text-muted` (نصّ مساعد).
- **الحوافّ:** `border` للفواصل و`border-strong`، و`field-line` لحدّ الحقول وحدها (تباين 3 على الأقلّ)، و`card-line`
  لخطّ البطاقة: يظهر ليلاً، ونهاراً لبطاقة فوق بطاقة فقط.
- **الحيّ:** `vivid` للأشكال وحدها، والكلام فوقه `on-vivid`. و`phone-head` لشريط الهاتف العلويّ.
- **الظلّ:** لونه `shade` بشفافيّة: `shadow-[0_12px_28px_color-mix(in_srgb,var(--codiq-shade)_6%,transparent)]`.
- **الهويّة:** `accent` بدرجاته `-hover` و`-strong` و`-soft` و`-on-soft` و`-tint`.
- **الحالات:** `success` و`warning` و`danger`، ولكلٍّ منها `-soft` للخلفيّة و`-border` للحافّة.
- **الكلام على تعبئة:** `on-fill` لكلّ نصٍّ على `accent` أو `accent-strong` أو `success` أو `danger` المصمتة؛
  و`bg-codiq-accent` يأخذ لون التعبئة وحده: ليلاً تعبئة `accent` `#2B5FFF` وكلامه `#A9C0FF`.
- **أخرى:** `highlight` للّون غير الحالّ (وصفة، إعادة محاولة) و`highlight-soft` خلفه، و`rating` للنجمة، و`scrim` خلف النافذة بشفافيّة
  (`bg-codiq-scrim/45`).

**الحارس:** `pnpm theme:guard` يرفض أيّ لون مكتوب بقيمته (`#RRGGBB` أو `rgba(…)`) في أيّ ملفّ،
وفي ملفّات CSS خارج لوحات الألوان (ق-485) — سجلّ الاستثناءات
(`tests/theme-tokens.legacy.json`) فارغ منذ ق-368؛ ويرفض منذ ق-372 ألوان Tailwind الجاهزة (`bg-violet-50`،
`text-emerald-200`) لأنّها لونٌ خام باسمٍ آخر. السجلّ: ق-157 وق-340 وق-343 وق-368 وق-372.

**الشعار وصورة المشاركة:** `brand-coin` و`brand-ink` و`brand-spark` و`brand-deep` و`brand-well` لا يُعاد تعريفها لأيّ
سمة؛ صورة المشاركة (canvas) تقرؤها بـ`getComputedStyle` لأنّها لا تأخذ صنفاً.

**الأبيض والأسود:** `text-white` على تعبئة دور ممنوع منذ ق-370 (استعمل `on-fill`)؛ ويبقى الأبيض على اللوحة
الداكنة الثابتة `bg-codiq-brand-deep` (بطاقات البطل: تأكيد الطلب، ملخّص الدفع، تتبّع الطلب) لأنّها لا تفتح ليلاً؛
وعلى هذه اللوحة نفسها `deep-positive` (توفير) و`deep-caution` (تنبيه)، ثابتان مثلها؛
و`bg-black/50` غطاءٌ معتم بقصد.

**التباين (ق-370):** `pnpm night:test` يقرأ كلّ صنفٍ في الواجهة يجمع لون نصّ وخلفيّة دورٍ، ويشترط ٤٫٥:١
نهاراً وليلاً (و٣:١ للأشكال: النجمة والقلب). ويقرأ أسماء واجهة المتجر البديلة (`--storefront-*`) من جدولها (ق-371). يقرأ النصوص بمحلّل TypeScript لا بتعبيرٍ نمطيّ، وطرفَي كلّ تدرّج (ق-373). وجد عند كتابته ١٢ زوجاً تحت الحدّ: النصّ المساعد نهاراً (٣٫٦)،
والأبيض على التعبئات ليلاً (حتّى ١٫٧)، و`accent` على `accent-soft` (٤٫٣)، ونصّ الشارة الذهبيّة (٢٫٠).
أمّا `bg-white` لسطح فيُكتب `bg-codiq-surface` (`pnpm theme:literals` يطويها).

## الوضع الليليّ

`client/src/theme-night.css` **مولَّد** من ألوان النهار (`node tools/night-palette.mjs`، ق-283): غيّر لون النهار
وأعد التوليد، ولا تحرّر ملفّ الليل باليد. الوضع يُختار من زرّ السمة (`ThemeContext`) فيضع الصنف `dark` على الجذر.
ولأنّ المكوّن يسمّي دوراً، يتبع الليل بلا سطر إضافيّ. الاختبار: `theme-toggle.browser-acceptance.mjs`،
و`identity.browser-acceptance.mjs` يفتح صفحات كودك نهاراً وليلاً ويقيس كلّ كلمة ظاهرة.

## لون المتجر وخطّه

**للمتاجر ألوانها الثابتة، ولا تتبع ألوان المنصّة (ق-482):** `client/src/theme-store.css` يحمل قيمة لكلّ دور في
`index.css` — اللون والاستدارة والخطّ — و`theme-store-night.css` ليلُه المولَّد منه. صفحات `/store/…` تلبسها بالصنف
`store-colours` على الجذر (`lib/store-colours.ts`)، ويلبسه في اللوحة ما هو للمتجر: معاينة المظهر وورقة الفاتورة.
دورٌ جديد في `index.css` يحتاج سطراً هنا (`pnpm night:test` يرفض الناقص). وشعار Codiq وحده يبقى بألوان Codiq.

كلّ متجر يختار لوناً وخطّاً (م-2). [`client/src/lib/store-theme.ts`](../client/src/lib/store-theme.ts) يحوّل
اللون إلى لوحة نهارٍ وليل تُكتب فوق ألوان المتاجر في واجهة المتجر، وفي إطار المعاينة في لوحة التاجر.
المكوّن في الواجهة لا يعرف لون المتجر: يسمّي الدور نفسه، فيأخذ لون المتجر هناك ولون المنصّة في اللوحة.
الاختبار: `store-colours.browser-acceptance.mjs` يبدّل ألوان المنصّة كلّها ولا يتغيّر متجر.

## المكوّنات

- **الأساس:** `client/src/components/ui/` — `button` و`input` و`dialog` و`sheet` و`tabs` و`switch`
  و`notice` و`confirm-dialog` و`empty-state` و`skeleton` و`toast-host` وغيرها. استعملها قبل أن تكتب عنصراً جديداً.
- **إطار اللوحة:** `components/dashboard-shell/` (القائمة والشريط العلويّ وقائمة الهاتف) لكلّ لوحة (ق-376).
- **عنوان القسم ورابط الماركت:** `<SectionLabel icon={…}>` و`<MarketButtonLink>` (ق-379).
- **البطاقة:** `<Card look="lg">`، والحافّة تُسمّى إن خالفت المقاس: `look="sm line"` (ق-382).
- **الزرّ:** `<Button>`، و`variant="text"` لكلمة في سطر، و`className={buttonLook({…})}` لرابط يشبه الزرّ، و`<IconButton label>` و`<DeleteButton label>` لزرّ من أيقونة (ق-382). **الاستدارة** قيمة واحدة لكلّ الأزرار، `--codiq-button-radius` في `index.css`؛
  لا تكتب `rounded-…` على زرّ (`ui:guard`، ق-385).
- **اختيار من قلّة:** `<Chip on={…}>`، ومع `role="tab"` أو `"radio"` يقول الحالة باسمها الصحيح، و`<ChipTabs>` لصفّ تبويبات (ق-382).
- **رأس القائمة وذيلها:** `<RefreshButton>` و`<LoadMoreButton>`؛ والحذف مع تراجعه `useDeletion()` و`<DeletionFlow>` (ق-386).
- **الشارة ومربّع الأيقونة:** `<Badge tone="success">` و`<IconTile icon={…}>` (ق-381).
- **الحقل المحدَّد بإطار:** `<TextField>` و`<SelectField>` و`<TextAreaField>`، و`fieldSize="sm"` داخل الصفوف (ق-381).
- **سطر التحميل:** `<LoadingLine />` بجانب الأيقونة الدوّارة، و`<LoadingSkeleton>` للوحة كاملة (ق-377).
- **نتيجة الفعل:** `<Notice tone="danger">` أو `"success"` أو `"warning"` — لا تكتب السطر باليد (`ui:guard`، ق-374).
- **Astryx** (نظام Meta، تجريبيّ): بابٌ واحد `components/astryx/AstryxScope.tsx`، ويُحمَّل كسولاً فقط. متى يجوز
  استعماله وكيف: [`adr/ADR-008-astryx-design-system.md`](adr/ADR-008-astryx-design-system.md).
- **الشعار:** `<BrandLogo>`، و`onDark` على أرضيّة زرقاء أو غامقة. الملفّ الرسميّ كما هو (ق-463)، ونسختُه في
  `client/src/assets/brand/` تطابق [`brand/`](brand/) حرفاً بحرف (`pnpm night:test`).
- **هويّة المالك (ق-508):** ما ينشره من «الهوية البصرية» يُكتب فوق ألوان `index.css` في رأس الصفحة، والقاعدة في
  `shared/platform/identity.ts`. دورُ لونٍ رئيسيّ جديد يُضاف هناك نهاراً وليلاً (`pnpm platform-identity:test`).
- **هويّة المتجر (ق-509):** تُحفظ من `modules/store-look` وحده. ورقة جديدة للمتجر تأخذ `usePaperLook` من
  `order-print/documents.tsx`، وبريد جديد للزبون يخرج بشكل متجره من `notifications/store-mail.ts` بلا كود إضافيّ.
- **أيقونات الأقسام:** `sectionIcon("house")` من `ui/section-icon.tsx`، مملوءة من Phosphor. اسم جديد يُضاف هناك ثمّ
  `pnpm section:icons`. وبقيّة الأيقونات من lucide.
- **زرّ في الشريط العلويّ:** يأخذ `ON_BAR` من `dashboard-shell/on-bar.ts` فيُقرأ على شريط الهاتف الأزرق.
- **بريد المنصّة إلى التاجر:** شكله `notifications/mail-layout.ts` وحده، وشعاره `client/public/codiq-mail-logo.png`
  يرسمه `pnpm share:picture` من الملفّ الرسميّ الصغير بضعف قياسه (ق-504).
- **صورة الرابط:** `client/public/codiq-share.png` يرسمها `pnpm share:picture`؛ لصفحات كودك وحدها.

## الاتّجاه والتخطيط

- **العربيّة أوّلاً واتّجاه اليمين.** استعمل الخصائص المنطقيّة (`ms-`/`me-`، `start`/`end`) حيث يختلف المعنى بين
  الاتّجاهين.
- **لا تمرير أفقيّ** على ٣٦٠ و٣٩٠ و٧٦٨ و١٤٤٠ بكسلاً (21-هـ)؛ يختبره `responsive.browser-acceptance.mjs`.
- **التباين AA** على الأقلّ للنصّ؛ القيم في `index.css` مقيسة.
- **الأداء:** الصفحة التعريفيّة وواجهة المتجر لهما ميزانيّة حجمٍ مضغوط (`pnpm perf:guard`)، والشاشات الثقيلة تُحمَّل كسولاً.
