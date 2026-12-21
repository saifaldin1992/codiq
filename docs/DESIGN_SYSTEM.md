# نظام التصميم

Codiq مبنيّة على React 19 وTailwind 4 ومكوّنات Radix، بثلاث طبقات ألوان: ألوان المنصّة للوحات، ولون كلّ متجر
لواجهته، ووضع ليليّ يُشتقّ من النهار. الخطّ Rubik وNoto Sans Arabic بثلاثة أوزان، مستضافان من المنصّة نفسها (ق-326).

## الألوان أدوار لا قيم

**المصدر:** أعلى [`client/src/index.css`](../client/src/index.css)، وفيه شرح كلّ دور. المكوّن يسمّي **الدور**:

| بدل | اكتب |
|---|---|
| `text-[#1E6FDB]` | `text-codiq-accent` |
| `bg-[#FFF0F1]` | `bg-codiq-danger-soft` |
| `bg-white` لبطاقة | `bg-codiq-surface` |
| `text-[var(--codiq-accent)]` | `text-codiq-accent` (الصيغة الطويلة مرفوضة) |

**الأدوار الرئيسيّة:**
- **الأسطح:** `canvas` (الصفحة) و`surface` (البطاقة) و`surface-sunken` (بئر داخل بطاقة).
- **النصّ:** `text` و`text-secondary` (تسميات الحقول) و`text-muted` (نصّ مساعد).
- **الحوافّ:** `border` و`border-strong`.
- **الهويّة:** `accent` بدرجاته `-hover` و`-strong` و`-soft` و`-on-soft` و`-tint`.
- **الحالات:** `success` و`warning` و`danger`، ولكلٍّ منها `-soft` للخلفيّة و`-border` للحافّة.
- **أخرى:** `highlight` للّون غير الحالّ (وصفة، إعادة محاولة)، و`rating` للنجمة، و`scrim` خلف النافذة بشفافيّة
  (`bg-codiq-scrim/45`).

**الحارس:** `pnpm theme:guard` يرفض أيّ لون مكتوب بقيمته (`#RRGGBB`) في أيّ ملفّ — سجلّ الاستثناءات
(`tests/theme-tokens.legacy.json`) فارغ منذ ق-368. السجلّ: ق-157 وق-340 وق-343 وق-368.

**الشعار وصورة المشاركة:** `brand-coin` و`brand-ink` و`brand-spark` و`brand-deep` و`brand-well` لا يُعاد تعريفها لأيّ
سمة؛ صورة المشاركة (canvas) تقرؤها بـ`getComputedStyle` لأنّها لا تأخذ صنفاً.

**الأبيض والأسود:** `text-white` على خلفيّة ملوّنة (زرّ أساسيّ) مقصود ويبقى؛ و`bg-black/50` غطاءٌ معتم بقصد.
أمّا `bg-white` لسطح فيُكتب `bg-codiq-surface` (`pnpm theme:literals` يطويها).

## الوضع الليليّ

`client/src/theme-night.css` **مولَّد** من ألوان النهار (`node tools/night-palette.mjs`، ق-283): غيّر لون النهار
وأعد التوليد، ولا تحرّر ملفّ الليل باليد. الوضع يُختار من زرّ السمة (`ThemeContext`) فيضع الصنف `dark` على الجذر.
ولأنّ المكوّن يسمّي دوراً، يتبع الليل بلا سطر إضافيّ. الاختبار: `theme-toggle.browser-acceptance.mjs`.

## لون المتجر وخطّه

كلّ متجر يختار لوناً وخطّاً (م-2). [`client/src/lib/store-theme.ts`](../client/src/lib/store-theme.ts) يحوّل
اللون إلى لوحة نهارٍ وليل تُكتب فوق ألوان المنصّة في واجهة المتجر، وفي إطار المعاينة في لوحة التاجر.
المكوّن في الواجهة لا يعرف لون المتجر: يسمّي الدور نفسه، فيأخذ لون المتجر هناك ولون المنصّة في اللوحة.

## المكوّنات

- **الأساس:** `client/src/components/ui/` — `button` و`input` و`dialog` و`sheet` و`tabs` و`switch` و`card`
  و`confirm-dialog` و`empty-state` و`skeleton` و`toast-host` وغيرها. استعملها قبل أن تكتب عنصراً جديداً.
- **Astryx** (نظام Meta، تجريبيّ): بابٌ واحد `components/astryx/AstryxScope.tsx`، ويُحمَّل كسولاً فقط. متى يجوز
  استعماله وكيف: [`adr/ADR-008-astryx-design-system.md`](adr/ADR-008-astryx-design-system.md).
- **العلامة:** `components/BrandMark.tsx` (`BrandMark` و`BrandLockup`)، ومواصفاتها في [`brand/`](brand/).

## الاتّجاه والتخطيط

- **العربيّة أوّلاً واتّجاه اليمين.** استعمل الخصائص المنطقيّة (`ms-`/`me-`، `start`/`end`) حيث يختلف المعنى بين
  الاتّجاهين.
- **لا تمرير أفقيّ** على ٣٩٠ و٧٦٨ و١٤٤٠ بكسلاً (21-هـ)؛ يختبره `responsive.browser-acceptance.mjs`.
- **التباين AA** على الأقلّ للنصّ؛ القيم في `index.css` مقيسة.
- **الأداء:** الصفحة التعريفيّة وواجهة المتجر لهما ميزانيّة حجمٍ مضغوط (`pnpm perf:guard`)، والشاشات الثقيلة تُحمَّل كسولاً.
