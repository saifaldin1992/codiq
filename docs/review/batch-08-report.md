# تقرير الدفعة ٨ — صفحات الواجهة

## الخلاصة

**قُرئت الصفحات الـ٢٨ كلّها** (١١٬٧٣٤ سطراً؛ السجلّ: [batch-08-pages.md](batch-08-pages.md)): صفحات الدخول، والكاشير، والمتجر
الإلكترونيّ وحساب الزبون، ولوحات الأدوار. أُغلقت بتشغيل محلّيّ لكلّ خطوات CI: **٢٠٧ خطوة، نجحت كلّها من المرّة الأولى**.

| الدرجة | العدد | النتائج |
|---|---|---|
| حرج | ٠ | — |
| مهمّ | ٠ | — |
| تحسين | ٢ | ت-١ تقسيم `TillPage.tsx` · ت-٢ تقسيم `Home.tsx` (المسمّيان في الخطّة؛ نقلٌ حرفيّ) |

**تحقّق بلا إصلاح:** الكاشير يصنع معرّف التذكرة مرّة ويعيده عند الإعادة فلا تُسجَّل بيعة مرّتين، ويمحوه مع أيّ تعديل؛ صفحة الدفع في المتجر
تعرض المجموع نفسه الذي يحسبه الخادم ومفتاح عدم التكرار لكلّ محاولة؛ `returnTo` بعد الدخول لا يخرج من المتجر؛ التحويلات الأخرى من
الخادم؛ تتبّع الطلب برقمه وهاتفه معاً وبخطأ واحد. حرّاس الدفعة ٧ (توقيت بغداد، الصفحات، المكوّنات) تشمل الصفحات وتمرّ.

**الأرقام:** الكود المكرّر ٧٬٩٠٥ ← ٧٬٨٨٥ سطراً (نسخة `api` الكاشير صارت من `lib/dashboard-api`).

**للدفعة ١٣:** الكاشير دالّة واحدة بنحو ١٬٤٠٠ سطر — تقسيمها إلى مكوّنات تغييرٌ لا نقل.

---

## كلّ كومِت، كلّ ملفّ، كلّ مدى أسطر

**الكومِتات:** ٣ · **الملفّات:** ١٣ · **أسطر أُضيفت:** ٣٬٤٣١ · **أسطر حُذفت:** ٣٬٢٥٤

المدى: `c1e1450..HEAD` — أعيد توليده بـ `node tools/review-report.mjs --from c1e1450 --to HEAD …`

## c1e1450 — docs(review): batch 8 opened — the UI pages, every file with a row

التاريخ: 2026-11-28

> client/src/pages: 28 files, 11,734 lines — the sign-in pages, the till, the
> storefront and the shopper's account. The plan names TillPage.tsx and
> Home.tsx for splitting.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `docs/review/batch-08-pages.md` | أُضيف | 43 | 0 | — ← 1–43 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/docs/review/batch-08-pages.md b/docs/review/batch-08-pages.md
new file mode 100644
index 0000000..63b2844
--- /dev/null
+++ b/docs/review/batch-08-pages.md
@@ -0,0 +1,43 @@
+# سجلّ الدفعة ٨ — صفحات الواجهة
+
+قائمة الفحص في [README.md](README.md). كلّ ملفّ يُقرأ كاملاً؛ سطره هنا يُحدَّث عند الانتهاء منه.
+النطاق (الخطّة §٣، الدفعة ٨): صفحات الواجهة في `client/src/pages/` — لوحات الدخول، والكاشير، وصفحات المتجر الإلكترونيّ وحساب الزبون. 28 ملفّاً، 11,734 سطراً.
+ما يُقسَّم: `TillPage.tsx` و`Home.tsx` (المسمّيان في الخطّة)، وكلّ ملفّ فوق ٣٠٠ سطر يحتاج إصلاحاً — نقلٌ حرفيّ في كومِت مستقلّ قبل الإصلاح.
+الحرّاس الجدد من الدفعة ٧ (`baghdad:time` و`paged:screens` و`inline:components`) تشمل هذه الصفحات من الآن.
+
+| الملفّ | الأسطر | قُرئ في | النتائج |
+|---|---|---|---|
+| `client/src/pages/TillPage.tsx` | 1673 | — | لم يُقرأ |
+| `client/src/pages/Home.tsx` | 1588 | — | لم يُقرأ |
+| `client/src/pages/StorefrontCheckoutPage.tsx` | 903 | — | لم يُقرأ |
+| `client/src/pages/MerchantDashboard.tsx` | 853 | — | لم يُقرأ |
+| `client/src/pages/EngineeringArchitectureDashboard.tsx` | 607 | — | لم يُقرأ |
+| `client/src/pages/PlatformStaffDashboard.tsx` | 593 | — | لم يُقرأ |
+| `client/src/pages/CustomerOrderDetailPage.tsx` | 566 | — | لم يُقرأ |
+| `client/src/pages/OwnerDashboard.tsx` | 558 | — | لم يُقرأ |
+| `client/src/pages/StorefrontProductPage.tsx` | 476 | — | لم يُقرأ |
+| `client/src/pages/StaffDashboard.tsx` | 405 | — | لم يُقرأ |
+| `client/src/pages/CustomerAddressesPage.tsx` | 359 | — | لم يُقرأ |
+| `client/src/pages/StorefrontHomePage.tsx` | 352 | — | لم يُقرأ |
+| `client/src/pages/StorefrontCatalogPage.tsx` | 291 | — | لم يُقرأ |
+| `client/src/pages/DashboardLogin.tsx` | 276 | — | لم يُقرأ |
+| `client/src/pages/PasswordResetConsume.tsx` | 238 | — | لم يُقرأ |
+| `client/src/pages/CustomerAuthPage.tsx` | 234 | — | لم يُقرأ |
+| `client/src/pages/StorefrontTrackOrderPage.tsx` | 232 | — | لم يُقرأ |
+| `client/src/pages/StorefrontCartPage.tsx` | 230 | — | لم يُقرأ |
+| `client/src/pages/CustomerReturnsPage.tsx` | 207 | — | لم يُقرأ |
+| `client/src/pages/PasswordResetRequest.tsx` | 199 | — | لم يُقرأ |
+| `client/src/pages/CustomerWishlistPage.tsx` | 199 | — | لم يُقرأ |
+| `client/src/pages/UnsubscribePage.tsx` | 168 | — | لم يُقرأ |
+| `client/src/pages/CustomerOrdersPage.tsx` | 168 | — | لم يُقرأ |
+| `client/src/pages/CustomerPreferencesPage.tsx` | 107 | — | لم يُقرأ |
+| `client/src/pages/StorefrontPolicyPage.tsx` | 75 | — | لم يُقرأ |
+| `client/src/pages/DemoEntryPage.tsx` | 73 | — | لم يُقرأ |
+| `client/src/pages/StorefrontWrapper.tsx` | 57 | — | لم يُقرأ |
+| `client/src/pages/NotFound.tsx` | 47 | — | لم يُقرأ |
+
+## النتائج
+
+(تُضاف بالترتيب الذي تُكتشف به: ح = حرج، م = مهمّ، ت = تحسين، ر = ترتيب)
+
+### ملاحظات
```

</details>

## 7339124 — refactor(pages): split TillPage.tsx and Home.tsx by job, verbatim (review batch 8, ت-١، ت-٢)

التاريخ: 2026-11-28

> The plan names both.
>   TillPage.tsx (1,673) → pages/till/{shared,page}.tsx — 23 statements
>   Home.tsx (1,588)     → pages/home/{content,signup,showcase,pricing,page}.tsx — 23 statements
> Every statement copied unchanged; each old file re-exports its default
> export, so App.tsx's lazy imports and the service worker's till chunk are
> untouched (perf and sw guards pass on a fresh build). The till's copy of the
> fetch helper now comes from lib/dashboard-api (duplicated lines 7905 → 7885).
> Shape baseline transferred with --split; theme allowance moved with the
> colours (32+16+4+19 = 71).

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `client/src/pages/Home.tsx` | عُدّل | 3 | 1557 | 30–102 ← —، 104–107 ← 31–32، 109–1588 ← 34 |
| `client/src/pages/TillPage.tsx` | عُدّل | 3 | 1652 | 20–103 ← —، 105–118 ← 21–22، 120–1673 ← 24 |
| `client/src/pages/home/content.tsx` | أُضيف | 202 | 0 | — ← 1–202 |
| `client/src/pages/home/page.tsx` | أُضيف | 741 | 0 | — ← 1–741 |
| `client/src/pages/home/pricing.tsx` | أُضيف | 271 | 0 | — ← 1–271 |
| `client/src/pages/home/showcase.tsx` | أُضيف | 109 | 0 | — ← 1–109 |
| `client/src/pages/home/signup.tsx` | أُضيف | 296 | 0 | — ← 1–296 |
| `client/src/pages/till/page.tsx` | أُضيف | 1510 | 0 | — ← 1–1510 |
| `client/src/pages/till/shared.tsx` | أُضيف | 174 | 0 | — ← 1–174 |
| `phase1-backend/tests/theme-tokens.legacy.json` | عُدّل | 5 | 2 | 61 ← —، 66 ← 65–69 |
| `tools/duplicate-baseline.json` | عُدّل | 3 | 5 | 4–6 ← 4–6، 24 ← —، 114 ← — |
| `tools/shape-baseline.json` | عُدّل | 35 | 10 | 2224–2228 ← —، 2299–2303 ← —، — ← 2299–2333 |

هذا الكومِت غيّر ٦٬٥٧٨ سطراً — كلّ سطر منها: `git show 7339124`.

## e14fc22 — docs(review): batch 8 log — every page read; two splits, no defect found

التاريخ: 2026-11-28

> All 28 pages have their row. The till and the storefront checkout mirror the
> server's sums and are idempotent; redirects after sign-in come from the server
> or are checked; batch 7's guards (Baghdad time, paged lists, inline
> components) cover the pages and pass. The two findings are the plan's splits.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `docs/review/batch-08-pages.md` | عُدّل | 36 | 28 | 10–37 ← 10–37، — ← 43–48، — ← 50–51 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/docs/review/batch-08-pages.md b/docs/review/batch-08-pages.md
index 63b2844..70aa910 100644
--- a/docs/review/batch-08-pages.md
+++ b/docs/review/batch-08-pages.md
@@ -9,30 +9,30 @@
 |---|---|---|---|
-| `client/src/pages/TillPage.tsx` | 1673 | — | لم يُقرأ |
-| `client/src/pages/Home.tsx` | 1588 | — | لم يُقرأ |
-| `client/src/pages/StorefrontCheckoutPage.tsx` | 903 | — | لم يُقرأ |
-| `client/src/pages/MerchantDashboard.tsx` | 853 | — | لم يُقرأ |
-| `client/src/pages/EngineeringArchitectureDashboard.tsx` | 607 | — | لم يُقرأ |
-| `client/src/pages/PlatformStaffDashboard.tsx` | 593 | — | لم يُقرأ |
-| `client/src/pages/CustomerOrderDetailPage.tsx` | 566 | — | لم يُقرأ |
-| `client/src/pages/OwnerDashboard.tsx` | 558 | — | لم يُقرأ |
-| `client/src/pages/StorefrontProductPage.tsx` | 476 | — | لم يُقرأ |
-| `client/src/pages/StaffDashboard.tsx` | 405 | — | لم يُقرأ |
-| `client/src/pages/CustomerAddressesPage.tsx` | 359 | — | لم يُقرأ |
-| `client/src/pages/StorefrontHomePage.tsx` | 352 | — | لم يُقرأ |
-| `client/src/pages/StorefrontCatalogPage.tsx` | 291 | — | لم يُقرأ |
-| `client/src/pages/DashboardLogin.tsx` | 276 | — | لم يُقرأ |
-| `client/src/pages/PasswordResetConsume.tsx` | 238 | — | لم يُقرأ |
-| `client/src/pages/CustomerAuthPage.tsx` | 234 | — | لم يُقرأ |
-| `client/src/pages/StorefrontTrackOrderPage.tsx` | 232 | — | لم يُقرأ |
-| `client/src/pages/StorefrontCartPage.tsx` | 230 | — | لم يُقرأ |
-| `client/src/pages/CustomerReturnsPage.tsx` | 207 | — | لم يُقرأ |
-| `client/src/pages/PasswordResetRequest.tsx` | 199 | — | لم يُقرأ |
-| `client/src/pages/CustomerWishlistPage.tsx` | 199 | — | لم يُقرأ |
-| `client/src/pages/UnsubscribePage.tsx` | 168 | — | لم يُقرأ |
-| `client/src/pages/CustomerOrdersPage.tsx` | 168 | — | لم يُقرأ |
-| `client/src/pages/CustomerPreferencesPage.tsx` | 107 | — | لم يُقرأ |
-| `client/src/pages/StorefrontPolicyPage.tsx` | 75 | — | لم يُقرأ |
-| `client/src/pages/DemoEntryPage.tsx` | 73 | — | لم يُقرأ |
-| `client/src/pages/StorefrontWrapper.tsx` | 57 | — | لم يُقرأ |
-| `client/src/pages/NotFound.tsx` | 47 | — | لم يُقرأ |
+| `client/src/pages/TillPage.tsx` | 1673 | 2026-11-28 (كاملاً) | ت-١ (قُسّم). معرّف التذكرة يُصنع مرّة ويبقى عبر الإخفاقات (الإعادة إعادة لا بيعة ثانية) ويُمحى مع أيّ تعديل؛ الباقي من المبلغ المستلم؛ البيع دون اتّصال من اللقطة |
+| `client/src/pages/Home.tsx` | 1588 | 2026-11-28 (كاملاً) | ت-٢ (قُسّم). الأسعار من `/api/public/plans`؛ التسجيل ثمّ طلب الترقية للخطّة المختارة |
+| `client/src/pages/StorefrontCheckoutPage.tsx` | 903 | 2026-11-28 (كاملاً) | المجموع مرآة الخادم (الكوبون ثمّ النقاط بسقف المتبقّي للبضاعة ثمّ التوصيل)؛ مفتاح عدم التكرار لكلّ محاولة؛ الإعادة لا تُحسب شراءً مرّتين |
+| `client/src/pages/MerchantDashboard.tsx` | 853 | 2026-11-28 (كاملاً) | الجلسة من الخادم؛ الخروج يُبطل الجلسة على الخادم |
+| `client/src/pages/EngineeringArchitectureDashboard.tsx` | 607 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/PlatformStaffDashboard.tsx` | 593 | 2026-11-28 (كاملاً) | الصلاحيّات من جلسة الخادم؛ تفعيل TOTP إلزاميّ |
+| `client/src/pages/CustomerOrderDetailPage.tsx` | 566 | 2026-11-28 (كاملاً) | الإلغاء بسبب في خطوتين؛ الوصفة صورة؛ المجموع بكلّ بنوده (حارس `order:money`) |
+| `client/src/pages/OwnerDashboard.tsx` | 558 | 2026-11-28 (كاملاً) | الجلسة من الخادم؛ الخروج يُبطلها |
+| `client/src/pages/StorefrontProductPage.tsx` | 476 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/StaffDashboard.tsx` | 405 | 2026-11-28 (كاملاً) | الصلاحيّات من جلسة الخادم وحدها؛ القائمة بحسبها |
+| `client/src/pages/CustomerAddressesPage.tsx` | 359 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/StorefrontHomePage.tsx` | 352 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/StorefrontCatalogPage.tsx` | 291 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/DashboardLogin.tsx` | 276 | 2026-11-28 (كاملاً) | `redirectTo` من الخادم |
+| `client/src/pages/PasswordResetConsume.tsx` | 238 | 2026-11-28 (كاملاً) | `redirectTo` من الخادم ويُفحص نصّاً |
+| `client/src/pages/CustomerAuthPage.tsx` | 234 | 2026-11-28 (كاملاً) | `returnTo` لا يقبل إلّا مساراً داخل المتجر نفسه بلا «//» |
+| `client/src/pages/StorefrontTrackOrderPage.tsx` | 232 | 2026-11-28 (كاملاً) | التتبّع برقم الطلب والهاتف معاً، بـPOST، والخطأ واحد للحالتين |
+| `client/src/pages/StorefrontCartPage.tsx` | 230 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/CustomerReturnsPage.tsx` | 207 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/PasswordResetRequest.tsx` | 199 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/CustomerWishlistPage.tsx` | 199 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/UnsubscribePage.tsx` | 168 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/CustomerOrdersPage.tsx` | 168 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/CustomerPreferencesPage.tsx` | 107 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/StorefrontPolicyPage.tsx` | 75 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/DemoEntryPage.tsx` | 73 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/StorefrontWrapper.tsx` | 57 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
+| `client/src/pages/NotFound.tsx` | 47 | 2026-11-28 (كاملاً) | قُرئ: المسارات بحارسها والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ (التوقيت والصفحات والمكوّنات) تمرّ عليه؛ لا نتيجة |
 
@@ -42,2 +42,10 @@
 
+### [ت-١] تقسيم صفحة الكاشير — تحسين
+- `TillPage.tsx` (١٬٦٧٣، المسمّى في الخطّة) ← `till/{shared,page}`، نقلٌ حرفيّ (٢٣ جملة)؛ الصفحة نفسها دالّة واحدة كبيرة تبقى للدفعة ١٣.
+
+### [ت-٢] تقسيم صفحة الهبوط — تحسين
+- `Home.tsx` (١٬٥٨٨، المسمّى في الخطّة) ← `home/{content,signup,showcase,pricing,page}`، نقلٌ حرفيّ (٢٣ جملة).
+
 ### ملاحظات
+- لا خلل وُجد في الصفحات: مسارات المال (الكاشير والدفع) مرآة الخادم ومحميّة بعدم التكرار، والتحويلات بعد الدخول من الخادم أو مفحوصة. حرّاس الدفعة ٧ تشمل الصفحات وتمرّ.
+- الصفحات الكبيرة دالّة واحدة (`TillPage` ١٬٤٠٠ سطر) — تقسيمها إلى مكوّنات تغيير لا نقل، للدفعة ١٣.
```

</details>

