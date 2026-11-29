# تقرير الدفعة ١٣ — الحذف والتوحيد

## الخلاصة

على الكود كلّه بعد أن رُوجع (السجلّ: [batch-13-cleanup.md](batch-13-cleanup.md)). كلّ حذف بُحث عنه نصّيّاً في المستودع كلّه قبل أن يُحذف، لا لأنّ الكاشف قاله وحده. أُغلقت **مع الدفعة ١٢** بتشغيل محلّيّ لكلّ خطوات CI على قاعدة جديدة من الهجرات: **٢١٥ خطوة نجحت كلّها**.

| المقياس | قبل | بعد |
|---|---|---|
| ملفّات لا يصل إليها شيء | ٦ | ٠ |
| تصديرات لا يستوردها أحد | ٢٢٩ | ٠ (واستثناءان مكتوبا السبب) |
| مكتبات غير مستعملة | ٠ | ٠ |
| نسخ دالّة الطلب المطابقة حرفاً | ١٩ | ٠ |
| الكود المكرّر | ٧٬٨٣٩ سطراً | ٧٬٦٥٩ |
| مفاتيح إعداد لا يقرؤها شيء | ٠ | ٠ |

**ما حُذف:** ستّة ملفّات، و٣١ تصريحاً لا يستعمله شيء، ومزوّد سمة قابلة للتبديل لم يُشغَّل قطّ، وترجمةُ رمز خطأ لا يرسله الخادم (كانت تقول «ثلاثة متاجر» والحدّ اليوم من الخطّة).

**ما بقي عمداً، مكتوب السبب:** دالّتا قراءة مفتاح مزوّد الرسائل وكتابته مشفّراً — الباب الوحيد لتكامل مجمَّد، وحذفهما يُسقط التشفير يوم يُضاف. و٢٣ دالّة طلب تختلف سلوكاً (توحيدها يغيّر رسالة الخطأ).

**أخطاء منّي أمسكتها الأدوات:** عدّادي حذف ثابتاً مستعملاً بالانتشار (`...X`) فرفضه المترجم؛ وحارسان كانا يقرآن كلمة `export` نصّاً فسقطا — صارا يفحصان ما يعنيانه. وعلّمني CI ألّا أعدّل الكود أثناء تشغيله: تشغيلٌ تخلّلته تعديلاتي أُوقف وأُعيد من أوّله.

**لا تغيير يراه الناس.**

**الكومِتات:** ٥ · **الملفّات:** ١٤٣ · **أسطر أُضيفت:** ١٬٨٧٥ · **أسطر حُذفت:** ١٬٤٥٤

المدى: `01ad89f..HEAD` — أعيد توليده بـ `node tools/review-report.mjs --from 01ad89f --to HEAD …`

## 01ad89f — chore: delete six files nothing reaches (review batch 13)

التاريخ: 2026-11-29

> DashboardOverview.tsx, landing/Faq.tsx, landing/HeroMotif.tsx,
> hooks/useMobile.tsx, client/src/const.ts and shared/const.ts: the unused-code
> detector found no importer, and a search of the whole repository (tests,
> scripts, CI, docs) found only the guards' own baselines and an old audit's
> mention. Faq and HeroMotif had been kept "for cheap restoration" after the
> landing redesign; git keeps them as cheaply, and Home.tsx's note now names
> the commit to restore from. Unreached files 6 -> 0; types and guards pass.
> Opens the batch 13 log.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `client/src/components/DashboardOverview.tsx` | حُذف | 0 | 189 | 1–189 ← — |
| `client/src/components/landing/Faq.tsx` | حُذف | 0 | 116 | 1–116 ← — |
| `client/src/components/landing/HeroMotif.tsx` | حُذف | 0 | 132 | 1–132 ← — |
| `client/src/const.ts` | حُذف | 0 | 1 | 1 ← — |
| `client/src/hooks/useMobile.tsx` | حُذف | 0 | 19 | 1–19 ← — |
| `client/src/pages/Home.tsx` | عُدّل | 3 | 2 | 23–24 ← 23–25 |
| `docs/review/batch-13-cleanup.md` | أُضيف | 25 | 0 | — ← 1–25 |
| `phase1-backend/tests/theme-tokens.legacy.json` | عُدّل | 0 | 3 | 5 ← —، 45–46 ← — |
| `shared/const.ts` | حُذف | 0 | 2 | 1–2 ← — |
| `tools/duplicate-baseline.json` | عُدّل | 4 | 4 | 4–6 ← 4–6، 191 ← 191 |
| `tools/shape-baseline.json` | عُدّل | 5 | 20 | 9 ← 9، 11 ← 11، 560 ← 560، 741 ← 741، 1109–1113 ← —، 1549–1558 ← —، 1581 ← 1566 |
| `tools/unused-baseline.json` | عُدّل | 2 | 9 | 3 ← 3، 7–14 ← 7 |

هذا الكومِت غيّر ٥٣٦ سطراً — كلّ سطر منها: `git show 01ad89f`.

## b869b71 — chore: 229 exports nothing imports -> 0, and a theme switch that never switched (review batch 13)

التاريخ: 2026-11-29

> 195 names were used only in their own file: `export` dropped, code kept.
> 12 names in the split files' barrels were re-exported to no importer:
> dropped from the lists. 31 had no use at all and are deleted — 19 inferred
> zod types, two redirect helpers, flattenCategoryTree, escapeLikeNeedle (the
> search escapes in the database now, and no `contains` filter remains),
> duplicate lists the schemas already check by name, a length constant never
> read, and five Card parts and SheetFooter from the UI kit.
> Two are kept, with the reason written into the detector's new KEPT list:
> the sealed read and write of the SMS provider key, the only sanctioned door
> for an integration still frozen. Deleting them would drop the encryption the
> day the integration lands.
> ThemeContext was a template's switchable provider that App never switched
> on and nothing read; it keeps the one thing it did (no `dark` class).
> Two guards read the word `export` as text (platform-nav, logging) and now
> check what they mean. My own counter took a spread for a property access and
> deleted MARKET_PAYMENT_METHODS; the compiler refused, and it is back,
> unexported. Types, lint and every guard pass.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `client/src/App.tsx` | عُدّل | 1 | 9 | 273–277 ← —، 281–284 ← 276 |
| `client/src/components/DeleteConfirmSheet.tsx` | عُدّل | 3 | 10 | 37–43 ← —، 62 ← 55، 242 ← 235، 644 ← 637 |
| `client/src/components/DemoBanner.tsx` | عُدّل | 1 | 2 | 17–18 ← 17 |
| `client/src/components/ProductCard.tsx` | عُدّل | 1 | 1 | 13 ← 13 |
| `client/src/components/ProductShareCard.tsx` | عُدّل | 1 | 1 | 34 ← 34 |
| `client/src/components/StorefrontFooter.tsx` | عُدّل | 3 | 3 | 29 ← 29، 35 ← 35، 38 ← 38 |
| `client/src/components/VariantManager.tsx` | عُدّل | 1 | 1 | 253 ← 253 |
| `client/src/components/ui/card.tsx` | عُدّل | 1 | 54 | 18–60 ← —، 65–75 ← 22 |
| `client/src/components/ui/password-strength-meter.tsx` | عُدّل | 1 | 1 | 66 ← 66 |
| `client/src/components/ui/sheet.tsx` | عُدّل | 1 | 11 | 88–97 ← —، 108 ← 98 |
| `client/src/config/navigation.ts` | عُدّل | 2 | 2 | 43 ← 43، 603 ← 603 |
| `client/src/contexts/ThemeContext.tsx` | عُدّل | 12 | 62 | 1–31 ← 1–9، 33–63 ← 11–13 |
| `client/src/dashboard/merchant-screens.tsx` | عُدّل | 3 | 3 | 44 ← 44، 48 ← 48، 50 ← 50 |
| `client/src/hooks/useComposition.ts` | عُدّل | 2 | 2 | 4 ← 4، 11 ← 11 |
| `client/src/hooks/usePlatformBrand.ts` | عُدّل | 1 | 1 | 16 ← 16 |
| `client/src/lib/category-tree.ts` | عُدّل | 2 | 18 | 9 ← 9، 17 ← 17، 47–62 ← — |
| `client/src/lib/landing-motion.ts` | عُدّل | 1 | 1 | 31 ← 31 |
| `client/src/lib/storefront-api.ts` | عُدّل | 12 | 12 | 116 ← 116، 126 ← 126، 171 ← 171، 237 ← 237، 281 ← 281، 315 ← 315، 320 ← 320، 332–333 ← 332–333، 344 ← 344، 355 ← 355، 777 ← 777 |
| `client/src/lib/storefront-pixels.ts` | عُدّل | 1 | 1 | 28 ← 28 |
| `client/src/lib/till-queue.ts` | عُدّل | 7 | 9 | 23–26 ← 23–26، 44 ← 44، 46 ← 46، 57 ← 57، 687–688 ← — |
| `client/src/market/components/OrderAfterSales.tsx` | عُدّل | 2 | 2 | 35 ← 35، 44 ← 44 |
| `client/src/market/market-cart.ts` | عُدّل | 2 | 2 | 31 ← 31، 37 ← 37 |
| `client/src/market/market-links.ts` | عُدّل | 1 | 1 | 2 ← 2 |
| `client/src/market/market-location.ts` | عُدّل | 1 | 1 | 20 ← 20 |
| `client/src/market/pages/MarketCategoriesPage.tsx` | عُدّل | 1 | 1 | 7 ← 7 |
| `client/src/market/pages/MarketHelpPages.tsx` | عُدّل | 1 | 1 | 172 ← 172 |
| `client/src/market/pages/MarketReelsPage.tsx` | عُدّل | 1 | 1 | 26 ← 26 |
| `docs/review/batch-13-cleanup.md` | عُدّل | 13 | 0 | — ← 26–38 |
| `phase1-backend/src/auth/redirects.ts` | عُدّل | 0 | 8 | 56–59 ← —، 64–67 ← — |
| `phase1-backend/src/db/database-url.ts` | عُدّل | 1 | 1 | 1 ← 1 |
| `phase1-backend/src/http/api-version.ts` | عُدّل | 1 | 1 | 49 ← 49 |
| `phase1-backend/src/http/routes/store-traffic.ts` | عُدّل | 1 | 1 | 50 ← 50 |
| `phase1-backend/src/http/schemas/catalog.schema.ts` | عُدّل | 1 | 1 | 68 ← 68 |
| `phase1-backend/src/http/schemas/list.schema.ts` | عُدّل | 3 | 10 | 19 ← 19، 25 ← 25، 37 ← 37، 47–53 ← — |
| `phase1-backend/src/http/schemas/loyalty.schema.ts` | عُدّل | 0 | 1 | 33 ← — |
| `phase1-backend/src/http/schemas/marketing.schema.ts` | عُدّل | 0 | 2 | 105 ← —، 126 ← — |
| `phase1-backend/src/http/schemas/notifications.schema.ts` | عُدّل | 3 | 5 | 24 ← 24، 36 ← 36، 46 ← 46، 59–60 ← — |
| `phase1-backend/src/http/schemas/registration.schema.ts` | عُدّل | 0 | 1 | 39 ← — |
| `phase1-backend/src/http/schemas/returns.schema.ts` | عُدّل | 0 | 1 | 38 ← — |
| `phase1-backend/src/http/schemas/reviews.schema.ts` | عُدّل | 0 | 2 | 30 ← —، 44 ← — |
| `phase1-backend/src/http/schemas/search.schema.ts` | عُدّل | 5 | 7 | 29–30 ← 29–30، 40 ← 40، 53 ← 53، 59 ← 59، 79–80 ← — |
| `phase1-backend/src/http/schemas/team.schema.ts` | عُدّل | 2 | 6 | 29 ← 29، 32 ← 32، 68–71 ← — |
| `phase1-backend/src/http/schemas/trash.schema.ts` | عُدّل | 0 | 1 | 54 ← — |
| `phase1-backend/src/http/schemas/wishlist.schema.ts` | عُدّل | 0 | 1 | 25 ← — |
| `phase1-backend/src/modules/market-account/account.service.ts` | عُدّل | 1 | 1 | 20 ← 20 |
| `phase1-backend/src/modules/market-account/shopper-auth.ts` | عُدّل | 1 | 1 | 16 ← 16 |
| `phase1-backend/src/modules/market-cart/cart.service.ts` | عُدّل | 1 | 1 | 15 ← 15 |
| `phase1-backend/src/modules/market-cart/cart/rules.ts` | عُدّل | 1 | 1 | 9 ← 9 |
| `phase1-backend/src/modules/market-cart/checkout.service.ts` | عُدّل | 1 | 1 | 18 ← 18 |
| `phase1-backend/src/modules/market-catalog/products.service.ts` | عُدّل | 0 | 1 | 145 ← — |
| `phase1-backend/src/modules/market-catalog/schema.ts` | عُدّل | 4 | 4 | 4 ← 4، 16–17 ← 16–17، 26 ← 26 |
| `phase1-backend/src/modules/market-geo/service.ts` | عُدّل | 1 | 1 | 4 ← 4 |
| `phase1-backend/src/modules/market-help/favourites.service.ts` | عُدّل | 1 | 1 | 20 ← 20 |
| `phase1-backend/src/modules/market-home/home.service.ts` | عُدّل | 10 | 12 | 29 ← 29، 55 ← 55، 82 ← 82، 113–121 ← 113–119 |
| `phase1-backend/src/modules/market-home/schema.ts` | عُدّل | 3 | 18 | 4–10 ← 4–5، 20 ← 15، 30–39 ← — |
| `phase1-backend/src/modules/market-orders/after-sales.service.ts` | عُدّل | 0 | 2 | 18–19 ← — |
| `phase1-backend/src/modules/market-partner/partner.service.ts` | عُدّل | 2 | 7 | 25 ← 25، 27–32 ← 27 |
| `phase1-backend/src/modules/market-partner/partner/links.ts` | عُدّل | 1 | 1 | 15 ← 15 |
| `phase1-backend/src/modules/market-stores/directory.service.ts` | عُدّل | 1 | 3 | 146–147 ← —، 434 ← 432 |
| `phase1-backend/src/modules/market-stores/schema.ts` | عُدّل | 1 | 1 | 4 ← 4 |
| `phase1-backend/src/modules/market-support/tickets.service.ts` | عُدّل | 3 | 3 | 39–40 ← 39–40، 55 ← 55 |
| `phase1-backend/src/modules/market-visual/routes.ts` | عُدّل | 1 | 1 | 34 ← 34 |
| `phase1-backend/src/modules/market-visual/visual.service.ts` | عُدّل | 1 | 1 | 31 ← 31 |
| `phase1-backend/src/modules/platform-module.ts` | عُدّل | 1 | 1 | 27 ← 27 |
| `phase1-backend/src/notifications/resend-webhook.ts` | عُدّل | 2 | 2 | 31 ← 31، 75 ← 75 |
| `phase1-backend/src/services/abandoned-cart.service.ts` | عُدّل | 4 | 4 | 29–31 ← 29–31، 33 ← 33 |
| `phase1-backend/src/services/csv-transfer.service.ts` | عُدّل | 5 | 5 | 33 ← 33، 36 ← 36، 52 ← 52، 87 ← 87، 716 ← 716 |
| `phase1-backend/src/services/customer-directory.service.ts` | عُدّل | 2 | 2 | 23 ← 23، 25 ← 25 |
| `phase1-backend/src/services/delivery.service.ts` | عُدّل | 3 | 12 | 39 ← 39، 41–49 ← 41، 51 ← 43، 53 ← — |
| `phase1-backend/src/services/delivery/fields.ts` | عُدّل | 3 | 5 | 7 ← 7، 9 ← 9، 12 ← 12، 21–22 ← — |
| `phase1-backend/src/services/delivery/manifest.ts` | عُدّل | 1 | 1 | 10 ← 10 |
| `phase1-backend/src/services/delivery/reconciliation.ts` | عُدّل | 1 | 1 | 16 ← 16 |
| `phase1-backend/src/services/guest-checkout.service.ts` | عُدّل | 3 | 3 | 41 ← 41، 55 ← 55، 162 ← 162 |
| `phase1-backend/src/services/inventory-movements.service.ts` | عُدّل | 1 | 1 | 31 ← 31 |
| `phase1-backend/src/services/list-page.ts` | عُدّل | 1 | 1 | 54 ← 54 |
| `phase1-backend/src/services/marketing-settings.service.ts` | عُدّل | 4 | 4 | 22–24 ← 22–24، 48 ← 48 |
| `phase1-backend/src/services/merchant-home.service.ts` | عُدّل | 1 | 1 | 61 ← 61 |
| `phase1-backend/src/services/merchant-monthly-report.service.ts` | عُدّل | 2 | 5 | 28 ← 28، 72–75 ← 72 |
| `phase1-backend/src/services/merchant-onboarding.service.ts` | عُدّل | 3 | 3 | 26 ← 26، 33 ← 33، 40 ← 40 |
| `phase1-backend/src/services/merchant-search.service.ts` | عُدّل | 7 | 23 | 61 ← 61، 65–66 ← 65–66، 69 ← 69، 84 ← 84، 99–113 ← —، 127 ← 112، 164 ← —، 166 ← 150 |
| `phase1-backend/src/services/merchant-store.service.ts` | عُدّل | 1 | 3 | 10 ← 10، 150–151 ← — |
| `phase1-backend/src/services/merchant-suspension.service.ts` | عُدّل | 3 | 3 | 65–66 ← 65–66، 68 ← 68 |
| `phase1-backend/src/services/messaging-caps.service.ts` | عُدّل | 2 | 2 | 23 ← 23، 25 ← 25 |
| `phase1-backend/src/services/order-bulk.service.ts` | عُدّل | 2 | 2 | 28 ← 28، 30 ← 30 |
| `phase1-backend/src/services/order-notes.service.ts` | عُدّل | 4 | 4 | 31–33 ← 31–33، 157 ← 157 |
| `phase1-backend/src/services/order-print.service.ts` | عُدّل | 2 | 2 | 24 ← 24، 26 ← 26 |
| `phase1-backend/src/services/owner-account.service.ts` | عُدّل | 2 | 2 | 41 ← 41، 55 ← 55 |
| `phase1-backend/src/services/owner-totp.service.ts` | عُدّل | 2 | 2 | 70 ← 70، 202 ← 202 |
| `phase1-backend/src/services/password.service.ts` | عُدّل | 1 | 1 | 67 ← 67 |
| `phase1-backend/src/services/payment-methods.service.ts` | عُدّل | 8 | 7 | 31 ← 31، 33 ← 33، 46 ← 46، 97 ← 97، 103 ← 103، 268 ← —، 274 ← 273، — ← 279–280 |
| `phase1-backend/src/services/platform-audit.service.ts` | عُدّل | 6 | 6 | 27 ← 27، 54 ← 54، 56 ← 56، 98 ← 98، 100 ← 100، 153 ← 153 |
| `phase1-backend/src/services/platform-brand.service.ts` | عُدّل | 2 | 2 | 36 ← 36، 93 ← 93 |
| `phase1-backend/src/services/platform-directory.service.ts` | عُدّل | 1 | 1 | 16 ← 16 |
| `phase1-backend/src/services/platform-pulse.service.ts` | عُدّل | 1 | 1 | 32 ← 32 |
| `phase1-backend/src/services/pos.service.ts` | عُدّل | 1 | 1 | 169 ← 169 |
| `phase1-backend/src/services/prescription.service.ts` | عُدّل | 0 | 8 | 25–32 ← — |
| `phase1-backend/src/services/product-review.service.ts` | عُدّل | 1 | 1 | 52 ← 52 |
| `phase1-backend/src/services/recommendation.service.ts` | عُدّل | 3 | 3 | 32 ← 32، 92 ← 92، 97 ← 97 |
| `phase1-backend/src/services/return-inspection.service.ts` | عُدّل | 1 | 1 | 41 ← 41 |
| `phase1-backend/src/services/session.service.ts` | عُدّل | 3 | 5 | 29 ← 29، 35 ← 35، 106–108 ← 106 |
| `phase1-backend/src/services/soft-delete/audit-log.service.ts` | عُدّل | 3 | 3 | 31 ← 31، 47 ← 47، 96 ← 96 |
| `phase1-backend/src/services/soft-delete/delete-preview.service.ts` | عُدّل | 1 | 1 | 24 ← 24 |
| `phase1-backend/src/services/storefront-seo.service.ts` | عُدّل | 1 | 1 | 37 ← 37 |
| `phase1-backend/src/services/whatsapp-manual.service.ts` | عُدّل | 5 | 9 | 33–38 ← 33–34، 50 ← 46، 78 ← 74، 160 ← 156 |
| `phase1-backend/tests/logging.guard.mjs` | عُدّل | 3 | 2 | 515–516 ← 515–517 |
| `phase1-backend/tests/platform-nav.guard.mjs` | عُدّل | 2 | 2 | 128–129 ← 128–129 |
| `tools/duplicate-baseline.json` | عُدّل | 1 | 1 | 6 ← 6 |
| `tools/shape-baseline.json` | عُدّل | 5 | 15 | 9 ← 9، 546 ← 546، 1070 ← 1070، 1111 ← 1111، 1659–1663 ← —، 1724–1728 ← —، 1746 ← 1736 |
| `tools/unused-baseline.json` | عُدّل | 2 | 232 | 4 ← 4، 9–239 ← 9 |
| `tools/unused-code.mjs` | عُدّل | 18 | 1 | — ← 194–209، 200 ← 216–217 |

هذا الكومِت غيّر ٩٨٢ سطراً — كلّ سطر منها: `git show b869b71`.

## 500323c — refactor(client): nineteen copies of the dashboards' JSON call become the one (review batch 13)

التاريخ: 2026-11-29

> 42 screen-local api()/call() helpers remained. Grouped by their text with
> spacing normalised, nineteen are character-for-character dashboardApi:
> seventeen screens and the maintenance and services shared files. Each now
> imports the one function under the name it already called
> (`dashboardApi as api`), so no call site changes.
> The unified function gets its test first: dashboard-api.unit.mjs (pnpm
> dashboard:api, in CI) with a stand-in fetch — the cookie, the JSON content
> type and how the caller's headers merge over it, the server's message, and
> the status in words when the reply is not JSON.
> The other 23 differ in behaviour (a coded ApiError, a 204, FormData uploads,
> GETs without a content type, a screen's own fallback message) and stay:
> unifying them would change what a merchant reads on an error. Duplicated
> lines 7,831 -> 7,659.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `.github/workflows/ci.yml` | عُدّل | 3 | 0 | — ← 150–152 |
| `client/src/components/MarketCatalogPanel.tsx` | عُدّل | 1 | 11 | — ← 10، 48–58 ← — |
| `client/src/components/MarketDealsPanel.tsx` | عُدّل | 1 | 11 | — ← 10، 55–65 ← — |
| `client/src/components/MerchantConfigPanel.tsx` | عُدّل | 1 | 11 | — ← 13، 32–42 ← — |
| `client/src/components/MerchantsDirectory.tsx` | عُدّل | 1 | 11 | — ← 22، 35–45 ← — |
| `client/src/components/OwnerAccountPanels.tsx` | عُدّل | 1 | 11 | 42–52 ← 42 |
| `client/src/components/PlatformConfigPanel.tsx` | عُدّل | 1 | 11 | — ← 10، 26–36 ← — |
| `client/src/components/PlatformMarketCampaignsPanel.tsx` | عُدّل | 1 | 10 | — ← 11، 46–55 ← — |
| `client/src/components/PlatformMarketCouponsPanel.tsx` | عُدّل | 1 | 10 | — ← 8، 36–45 ← — |
| `client/src/components/PlatformMarketImageIndexPanel.tsx` | عُدّل | 1 | 11 | — ← 9، 13–23 ← — |
| `client/src/components/PlatformMarketPanel.tsx` | عُدّل | 1 | 11 | — ← 10، 41–51 ← — |
| `client/src/components/PlatformMarketReelsPanel.tsx` | عُدّل | 1 | 11 | — ← 10، 29–39 ← — |
| `client/src/components/PlatformMarketSupportPanel.tsx` | عُدّل | 1 | 10 | — ← 10، 19–28 ← — |
| `client/src/components/PlatformMarketWheelPanel.tsx` | عُدّل | 1 | 10 | — ← 10، 53–62 ← — |
| `client/src/components/PlatformSettingsPanel.tsx` | عُدّل | 1 | 11 | 11–21 ← 11 |
| `client/src/components/PlatformStoresDirectory.tsx` | عُدّل | 1 | 11 | — ← 19، 54–64 ← — |
| `client/src/components/RegistrationCenter.tsx` | عُدّل | 1 | 11 | — ← 9، 20–30 ← — |
| `client/src/components/UpgradeRequestsPanel.tsx` | عُدّل | 1 | 11 | — ← 11، 36–46 ← — |
| `client/src/components/platform-maintenance/shared.tsx` | عُدّل | 1 | 10 | 51–60 ← 51 |
| `client/src/components/platform-services/shared.tsx` | عُدّل | 1 | 10 | 51–60 ← 51 |
| `docs/review/batch-13-cleanup.md` | عُدّل | 9 | 0 | — ← 39–47 |
| `package.json` | عُدّل | 1 | 0 | — ← 29 |
| `phase1-backend/tests/dashboard-api.unit.mjs` | أُضيف | 65 | 0 | — ← 1–65 |
| `tools/duplicate-baseline.json` | عُدّل | 12 | 22 | 4–6 ← 4–6، 20–21 ← —، 25 ← 23، 31 ← 29، 33 ← 31، 35–36 ← 33، 38–40 ← —، 42–46 ← 36–38، 49 ← 41، 61 ← 53، 72 ← —، 75 ← — |
| `tools/shape-baseline.json` | عُدّل | 9 | 9 | 1171 ← 1171، 1256 ← 1256، 1271 ← 1271، 1296 ← 1296، 1306 ← 1306، 1316 ← 1316، 1331 ← 1331، 1336 ← 1336، 1356 ← 1356 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml
index 881df2b..d9e31ad 100644
--- a/.github/workflows/ci.yml
+++ b/.github/workflows/ci.yml
@@ -149,2 +149,5 @@ jobs:
 
+      - name: "Unit — the dashboards' one JSON call (review batch 13)"
+        run: pnpm dashboard:api
+
       - name: "Unit — a market shopper reads Arabic errors, whatever the server wrote (review batch 2, م-١)"
diff --git a/client/src/components/MarketCatalogPanel.tsx b/client/src/components/MarketCatalogPanel.tsx
index b3171ad..99cde0c 100644
--- a/client/src/components/MarketCatalogPanel.tsx
+++ b/client/src/components/MarketCatalogPanel.tsx
@@ -9,2 +9,3 @@ import { CircleAlert, CircleCheck, LoaderCircle, Plus, Trash2 } from "lucide-rea
 import { Button } from "@/components/ui/button";
+import { dashboardApi as call } from "@/lib/dashboard-api";
 
@@ -47,13 +48,2 @@ const TAGS: { code: string; label: string }[] = [
 
-async function call<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
-
 function CategorySelect({
diff --git a/client/src/components/MarketDealsPanel.tsx b/client/src/components/MarketDealsPanel.tsx
index b7ecdf5..8d70413 100644
--- a/client/src/components/MarketDealsPanel.tsx
+++ b/client/src/components/MarketDealsPanel.tsx
@@ -9,2 +9,3 @@ import { Button } from "@/components/ui/button";
 import { fetchAllPages } from "@/lib/paged-list";
+import { dashboardApi as call } from "@/lib/dashboard-api";
 
@@ -54,13 +55,2 @@ const when = (iso: string) =>
 
-async function call<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
-
 export function MarketDealsPanel({ storeSlug }: { storeSlug?: string }) {
diff --git a/client/src/components/MerchantConfigPanel.tsx b/client/src/components/MerchantConfigPanel.tsx
index 28ce7cb..a48d8f9 100644
--- a/client/src/components/MerchantConfigPanel.tsx
+++ b/client/src/components/MerchantConfigPanel.tsx
@@ -12,2 +12,3 @@ import { LoaderCircle, SlidersHorizontal } from "lucide-react";
 import { Button } from "@/components/ui/button";
+import { dashboardApi as api } from "@/lib/dashboard-api";
 
@@ -31,13 +32,2 @@ type Setting = {
 
-async function api<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
-
 const valueText = (setting: Pick<Setting, "type">, value: number | boolean) =>
diff --git a/client/src/components/MerchantsDirectory.tsx b/client/src/components/MerchantsDirectory.tsx
index c4d9e17..5bb8afc 100644
--- a/client/src/components/MerchantsDirectory.tsx
+++ b/client/src/components/MerchantsDirectory.tsx
@@ -21,2 +21,3 @@ import { Button } from "@/components/ui/button";
 import { LoadMoreButton } from "@/components/LoadMoreButton";
+import { dashboardApi as api } from "@/lib/dashboard-api";
 
@@ -34,13 +35,2 @@ type RegistrationRequest = { id: string };
 
-async function api<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
-
 export function MerchantsDirectory({ navigate }: { navigate: (path: string) => void }) {
diff --git a/client/src/components/OwnerAccountPanels.tsx b/client/src/components/OwnerAccountPanels.tsx
index 002954f..cc48ac2 100644
--- a/client/src/components/OwnerAccountPanels.tsx
+++ b/client/src/components/OwnerAccountPanels.tsx
@@ -41,13 +41,3 @@ import { PasswordInput } from "@/components/ui/password-input";
 import { formatContactPhone } from "@/lib/platform-contact";
-
-async function api<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
+import { dashboardApi as api } from "@/lib/dashboard-api";
 
diff --git a/client/src/components/PlatformConfigPanel.tsx b/client/src/components/PlatformConfigPanel.tsx
index 7502f9e..9ddd42f 100644
--- a/client/src/components/PlatformConfigPanel.tsx
+++ b/client/src/components/PlatformConfigPanel.tsx
@@ -9,2 +9,3 @@ import { LoaderCircle, SlidersHorizontal } from "lucide-react";
 import { Button } from "@/components/ui/button";
+import { dashboardApi as api } from "@/lib/dashboard-api";
 
@@ -25,13 +26,2 @@ type Setting = {
 
-async function api<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
-
 const valueText = (setting: Pick<Setting, "type">, value: number | boolean | null) =>
diff --git a/client/src/components/PlatformMarketCampaignsPanel.tsx b/client/src/components/PlatformMarketCampaignsPanel.tsx
index e2f0ec8..e74e173 100644
--- a/client/src/components/PlatformMarketCampaignsPanel.tsx
+++ b/client/src/components/PlatformMarketCampaignsPanel.tsx
@@ -10,2 +10,3 @@ import { baghdadDayOf, fromBaghdadInput } from "@/lib/baghdad-time"; // ت-١
 import { fetchAllPages } from "@/lib/paged-list";
+import { dashboardApi as call } from "@/lib/dashboard-api";
 
@@ -45,12 +46,2 @@ type Deal = {
 
-async function call<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
 const input =
diff --git a/client/src/components/PlatformMarketCouponsPanel.tsx b/client/src/components/PlatformMarketCouponsPanel.tsx
index 0a98804..cd6fd95 100644
--- a/client/src/components/PlatformMarketCouponsPanel.tsx
+++ b/client/src/components/PlatformMarketCouponsPanel.tsx
@@ -7,2 +7,3 @@ import { CircleAlert, CircleCheck, LoaderCircle, Plus } from "lucide-react";
 import { Button } from "@/components/ui/button";
+import { dashboardApi as call } from "@/lib/dashboard-api";
 
@@ -35,12 +36,2 @@ type Report = {
 
-async function call<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
 const input =
diff --git a/client/src/components/PlatformMarketImageIndexPanel.tsx b/client/src/components/PlatformMarketImageIndexPanel.tsx
index 952b11f..2cf69d9 100644
--- a/client/src/components/PlatformMarketImageIndexPanel.tsx
+++ b/client/src/components/PlatformMarketImageIndexPanel.tsx
@@ -8,2 +8,3 @@ import { CircleAlert, CircleCheck, LoaderCircle, ScanSearch } from "lucide-react
 import { Button } from "@/components/ui/button";
+import { dashboardApi as call } from "@/lib/dashboard-api";
 
@@ -12,13 +13,2 @@ type Run = Status & { indexedNow: number; failed: number };
 
-async function call<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
-
 export function PlatformMarketImageIndexPanel() {
diff --git a/client/src/components/PlatformMarketPanel.tsx b/client/src/components/PlatformMarketPanel.tsx
index 02959ee..5e57df4 100644
--- a/client/src/components/PlatformMarketPanel.tsx
+++ b/client/src/components/PlatformMarketPanel.tsx
@@ -9,2 +9,3 @@ import { CircleAlert, CircleCheck, LoaderCircle, RefreshCw, Store } from "lucide
 import { Button } from "@/components/ui/button";
+import { dashboardApi as call } from "@/lib/dashboard-api";
 
@@ -40,13 +41,2 @@ const TABS: { status: Status; label: string }[] = [
 
-async function call<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
-
 const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
diff --git a/client/src/components/PlatformMarketReelsPanel.tsx b/client/src/components/PlatformMarketReelsPanel.tsx
index 2be486e..30f9079 100644
--- a/client/src/components/PlatformMarketReelsPanel.tsx
+++ b/client/src/components/PlatformMarketReelsPanel.tsx
@@ -9,2 +9,3 @@ import { LoadMoreButton } from "@/components/LoadMoreButton";
 import { fetchPage } from "@/lib/paged-list";
+import { dashboardApi as call } from "@/lib/dashboard-api";
 
@@ -28,13 +29,2 @@ const card =
 
-async function call<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
-
 export function PlatformMarketReelsPanel() {
diff --git a/client/src/components/PlatformMarketSupportPanel.tsx b/client/src/components/PlatformMarketSupportPanel.tsx
index a0abe89..7245141 100644
--- a/client/src/components/PlatformMarketSupportPanel.tsx
+++ b/client/src/components/PlatformMarketSupportPanel.tsx
@@ -9,2 +9,3 @@ import { Button } from "@/components/ui/button";
 import { SupportTicketsWorkspace } from "@/components/SupportTicketsWorkspace";
+import { dashboardApi as call } from "@/lib/dashboard-api";
 
@@ -18,12 +19,2 @@ const TABS: { id: Tab; label: string }[] = [
 
-async function call<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
 const input =
diff --git a/client/src/components/PlatformMarketWheelPanel.tsx b/client/src/components/PlatformMarketWheelPanel.tsx
index 7806691..dc029d7 100644
--- a/client/src/components/PlatformMarketWheelPanel.tsx
+++ b/client/src/components/PlatformMarketWheelPanel.tsx
@@ -9,2 +9,3 @@ import { Button } from "@/components/ui/button";
 import { fetchAllPages } from "@/lib/paged-list";
+import { dashboardApi as call } from "@/lib/dashboard-api";
 
@@ -52,12 +53,2 @@ type Coupon = { id: string; code: string; title: string };
 
-async function call<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
 const input =
diff --git a/client/src/components/PlatformSettingsPanel.tsx b/client/src/components/PlatformSettingsPanel.tsx
index 807df26..91e8b54 100644
--- a/client/src/components/PlatformSettingsPanel.tsx
+++ b/client/src/components/PlatformSettingsPanel.tsx
@@ -10,13 +10,3 @@ import { CircleAlert, Globe2, LoaderCircle, Plug2, ServerCog, UserCheck } from "
 import type { LucideIcon } from "lucide-react";
-
-async function api<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
+import { dashboardApi as api } from "@/lib/dashboard-api";
 
diff --git a/client/src/components/PlatformStoresDirectory.tsx b/client/src/components/PlatformStoresDirectory.tsx
index f0cbe28..8ade382 100644
--- a/client/src/components/PlatformStoresDirectory.tsx
+++ b/client/src/components/PlatformStoresDirectory.tsx
@@ -18,2 +18,3 @@ import {
 import { Button } from "@/components/ui/button";
+import { dashboardApi as api } from "@/lib/dashboard-api";
 
@@ -53,13 +54,2 @@ const STATUS_PILL: Record<StoreStatus, { label: string; className: string }> = {
 
-async function api<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
-
 export function PlatformStoresDirectory() {
diff --git a/client/src/components/RegistrationCenter.tsx b/client/src/components/RegistrationCenter.tsx
index 506ef36..3f7fc44 100644
--- a/client/src/components/RegistrationCenter.tsx
+++ b/client/src/components/RegistrationCenter.tsx
@@ -8,2 +8,3 @@ import { Button } from "@/components/ui/button";
 import { LoadMoreButton } from "@/components/LoadMoreButton";
+import { dashboardApi as api } from "@/lib/dashboard-api";
 
@@ -19,13 +20,2 @@ type RegistrationRequest = {
 
-async function api<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
-
 export function RegistrationCenter() {
diff --git a/client/src/components/UpgradeRequestsPanel.tsx b/client/src/components/UpgradeRequestsPanel.tsx
index 8efe110..97af83c 100644
--- a/client/src/components/UpgradeRequestsPanel.tsx
+++ b/client/src/components/UpgradeRequestsPanel.tsx
@@ -10,2 +10,3 @@ import { Button } from "@/components/ui/button";
 import { LoadMoreButton } from "@/components/LoadMoreButton";
+import { dashboardApi as api } from "@/lib/dashboard-api";
 
@@ -35,13 +36,2 @@ const STATUS_BADGES: Record<RequestRow["status"], { label: string; className: st
 
-async function api<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
-
 function RequestCard({
diff --git a/client/src/components/platform-maintenance/shared.tsx b/client/src/components/platform-maintenance/shared.tsx
index a3cc8a9..ab7e697 100644
--- a/client/src/components/platform-maintenance/shared.tsx
+++ b/client/src/components/platform-maintenance/shared.tsx
@@ -50,12 +50,3 @@ export type IncidentView = {
 
-export async function api<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
+export { dashboardApi as api } from "@/lib/dashboard-api";
 
diff --git a/client/src/components/platform-services/shared.tsx b/client/src/components/platform-services/shared.tsx
index fe98834..6263413 100644
--- a/client/src/components/platform-services/shared.tsx
+++ b/client/src/components/platform-services/shared.tsx
@@ -50,12 +50,3 @@ export type FeatureFlag = {
 
-export async function api<T>(url: string, init?: RequestInit): Promise<T> {
-  const response = await fetch(url, {
-    credentials: "same-origin",
-    ...init,
-    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
-  });
-  const body = await response.json().catch(() => null);
-  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
-  return body as T;
-}
+export { dashboardApi as api } from "@/lib/dashboard-api";
 
diff --git a/docs/review/batch-13-cleanup.md b/docs/review/batch-13-cleanup.md
index 821be46..22a81fe 100644
--- a/docs/review/batch-13-cleanup.md
+++ b/docs/review/batch-13-cleanup.md
@@ -38 +38,10 @@
 `ThemeContext.tsx` كان مزوّد سمة قابلة للتبديل من قالب: سياق، وتفضيل محفوظ، وزرّ تبديل. `App` لم يمرّر `switchable` قطّ، و`useTheme` بلا مستدعٍ. بقي ما كان يفعله فعلاً: الصفحة بلا صنف `dark`. ٦٤ سطراً ← ١٤.
+
+## ح-٤ — دالّة الطلب المنسوخة: ١٩ نسخة متطابقة ← الدالّة الواحدة
+
+بقيت ٤٢ دالّة طلب محلّيّة (`api`/`call`) في شاشات الواجهة. جُمعت بنصّها بعد توحيد المسافات:
+
+- **١٩ مطابقة حرفاً لحرف لـ`dashboardApi`** (`client/src/lib/dashboard-api.ts`): ١٧ شاشة وملفّا `shared.tsx` في الصيانة والخدمات. حُذفت، وصارت كلّ شاشة تستورد الدالّة الواحدة بالاسم الذي كانت تناديه (`dashboardApi as api`) فلا يتغيّر موضع نداء واحد.
+- **قبل الاستبدال اختبار للدالّة الموحَّدة** (قاعدة النقل الحرفيّ): `dashboard-api.unit.mjs` (`pnpm dashboard:api`) — الكعكة، ونوع المحتوى ودمجه مع رؤوس المنادي، ورسالة الخادم، ورسالة الحالة حين لا يكون الردّ JSON.
+- **٢٣ نسخة تختلف سلوكاً فبقيت:** خطأ مصنَّف `ApiError` بالرمز (٥ + ٦ مفردة)، ومعالجة `204` (٢)، ورفع `FormData` (٤)، وطلبات قراءة بلا نوع محتوى (٢)، ورسائل احتياطيّة خاصّة بكلّ شاشة. توحيدها يغيّر ما يراه التاجر عند الخطأ — ليس حذفاً ولا تكراراً حرفيّاً.
+- الكود المكرّر: ٧٬٨٣١ ← ٧٬٦٥٩ سطراً.
diff --git a/package.json b/package.json
index e952f94..b605db2 100644
--- a/package.json
+++ b/package.json
@@ -28,2 +28,3 @@
     "ledger:rules": "tsx phase1-backend/tests/ledger-rules.unit.mjs",
+    "dashboard:api": "tsx phase1-backend/tests/dashboard-api.unit.mjs",
     "price:label": "tsx phase1-backend/tests/price-label.unit.mjs",
diff --git a/phase1-backend/tests/dashboard-api.unit.mjs b/phase1-backend/tests/dashboard-api.unit.mjs
new file mode 100644
index 0000000..07cf412
--- /dev/null
+++ b/phase1-backend/tests/dashboard-api.unit.mjs
@@ -0,0 +1,65 @@
+/**
+ * Review batch 13 — the dashboards' one JSON call, before nineteen copies of it are replaced.
+ *
+ * Batch 7 found `api()` copied into 53 screens; nineteen are character-for-character this one.
+ * This holds what each copy did, so replacing them changes nothing: the session cookie goes
+ * along, the body is JSON unless the caller says otherwise, the server's Arabic message is the
+ * error, and a reply that is not JSON still fails with the status in plain words.
+ */
+import assert from "node:assert/strict";
+
+const { dashboardApi, dashboardFetch, apiErrorText } = await import(
+  "../../client/src/lib/dashboard-api.ts"
+);
+
+const calls = [];
+function reply(status, body) {
+  globalThis.fetch = async (url, init) => {
+    calls.push({ url, init });
+    return {
+      status,
+      ok: status >= 200 && status < 300,
+      json: async () => {
+        if (body === undefined) throw new SyntaxError("not json");
+        return body;
+      },
+    };
+  };
+}
+
+// a success: the body, with the cookie and a JSON content type
+reply(200, { orders: [1, 2] });
+assert.deepEqual(await dashboardApi("/api/x"), { orders: [1, 2] });
+assert.equal(calls.at(-1).init.credentials, "same-origin");
+assert.equal(calls.at(-1).init.headers["content-type"], "application/json");
+
+// the caller's method, body and headers go as given; its content type wins
+reply(200, {});
+await dashboardApi("/api/x", {
+  method: "PATCH",
+  body: "{}",
+  headers: { "content-type": "text/plain", "x-extra": "1" },
+});
+assert.equal(calls.at(-1).init.method, "PATCH");
+assert.equal(calls.at(-1).init.body, "{}");
+assert.deepEqual(calls.at(-1).init.headers, { "content-type": "text/plain", "x-extra": "1" });
+
+// a refusal: the server's message
+reply(422, { error: { code: "X", message: "الاسم مطلوب." } });
+await assert.rejects(dashboardApi("/api/x"), { message: "الاسم مطلوب." });
+
+// a refusal that is not JSON: the status, in words
+reply(502, undefined);
+await assert.rejects(dashboardApi("/api/x"), { message: "فشل الطلب (502)" });
+
+// dashboardFetch: no content type of its own (a FormData upload sets one)
+reply(200, { ok: true });
+await dashboardFetch("/api/upload", { method: "POST", body: "form" });
+assert.equal(calls.at(-1).init.headers, undefined);
+reply(500, undefined);
+await assert.rejects(dashboardFetch("/api/upload"), { message: "تعذر إتمام العملية." });
+
+assert.equal(apiErrorText({ error: { message: "مرفوض." } }), "مرفوض.");
+assert.equal(apiErrorText(null), "تعذر إتمام العملية.");
+
+console.log(JSON.stringify({ suite: "dashboard-api", status: "passed" }));
diff --git a/tools/duplicate-baseline.json b/tools/duplicate-baseline.json
index 5d156c2..81ac874 100644
--- a/tools/duplicate-baseline.json
+++ b/tools/duplicate-baseline.json
@@ -3,5 +3,5 @@
  "counts": {
-  "duplicatedLines": 7831,
-  "blocks": 559,
-  "percent": 5.48
+  "duplicatedLines": 7659,
+  "blocks": 540,
+  "percent": 5.36
  },
@@ -19,4 +19,2 @@
   "client/src/components/ManualMerchantForm.tsx": 9,
-  "client/src/components/MarketCatalogPanel.tsx": 8,
-  "client/src/components/MarketDealsPanel.tsx": 8,
   "client/src/components/MarketProfilePanel.tsx": 11,
@@ -24,3 +22,3 @@
   "client/src/components/MerchantAnalytics.tsx": 8,
-  "client/src/components/MerchantConfigPanel.tsx": 33,
+  "client/src/components/MerchantConfigPanel.tsx": 23,
   "client/src/components/MerchantFinancePanel.tsx": 33,
@@ -30,21 +28,15 @@
   "client/src/components/MerchantStoreSwitcher.tsx": 8,
-  "client/src/components/MerchantsDirectory.tsx": 28,
+  "client/src/components/MerchantsDirectory.tsx": 20,
   "client/src/components/NotificationCenter.tsx": 19,
-  "client/src/components/OwnerAccountPanels.tsx": 26,
+  "client/src/components/OwnerAccountPanels.tsx": 18,
   "client/src/components/PlansManager.tsx": 13,
-  "client/src/components/PlatformConfigPanel.tsx": 33,
-  "client/src/components/PlatformMarketCampaignsPanel.tsx": 12,
+  "client/src/components/PlatformConfigPanel.tsx": 23,
   "client/src/components/PlatformMarketContentPanel.tsx": 61,
-  "client/src/components/PlatformMarketCouponsPanel.tsx": 12,
-  "client/src/components/PlatformMarketImageIndexPanel.tsx": 8,
-  "client/src/components/PlatformMarketPanel.tsx": 8,
   "client/src/components/PlatformMarketPaymentsPanel.tsx": 8,
-  "client/src/components/PlatformMarketReelsPanel.tsx": 16,
-  "client/src/components/PlatformMarketSupportPanel.tsx": 12,
-  "client/src/components/PlatformMarketWheelPanel.tsx": 12,
-  "client/src/components/PlatformSettingsPanel.tsx": 28,
-  "client/src/components/PlatformStoresDirectory.tsx": 47,
+  "client/src/components/PlatformMarketReelsPanel.tsx": 8,
+  "client/src/components/PlatformSettingsPanel.tsx": 20,
+  "client/src/components/PlatformStoresDirectory.tsx": 39,
   "client/src/components/PlatformTeamManager.tsx": 65,
   "client/src/components/ProductReviews.tsx": 8,
-  "client/src/components/RegistrationCenter.tsx": 47,
+  "client/src/components/RegistrationCenter.tsx": 39,
   "client/src/components/ReturnInspectionHistory.tsx": 40,
@@ -60,3 +52,3 @@
   "client/src/components/SupportTicketsWorkspace.tsx": 19,
-  "client/src/components/UpgradeRequestsPanel.tsx": 27,
+  "client/src/components/UpgradeRequestsPanel.tsx": 19,
   "client/src/components/VariantManager.tsx": 11,
@@ -71,6 +63,4 @@
   "client/src/components/platform-maintenance/incidents.tsx": 13,
-  "client/src/components/platform-maintenance/shared.tsx": 8,
   "client/src/components/platform-maintenance/windows.tsx": 32,
   "client/src/components/platform-services/overrides.tsx": 28,
-  "client/src/components/platform-services/shared.tsx": 8,
   "client/src/components/stores-manager/list.tsx": 17,
diff --git a/tools/shape-baseline.json b/tools/shape-baseline.json
index 191952e..b21a5a9 100644
--- a/tools/shape-baseline.json
+++ b/tools/shape-baseline.json
@@ -1170,3 +1170,3 @@
    "longLines": 7,
-   "oversize": 289,
+   "oversize": 280,
    "longFunctions": 2
@@ -1255,3 +1255,3 @@
    "longLines": 19,
-   "oversize": 80,
+   "oversize": 71,
    "longFunctions": 2
@@ -1270,3 +1270,3 @@
    "longLines": 14,
-   "oversize": 493,
+   "oversize": 484,
    "longFunctions": 3
@@ -1295,3 +1295,3 @@
    "longLines": 9,
-   "oversize": 262,
+   "oversize": 253,
    "longFunctions": 2
@@ -1305,3 +1305,3 @@
    "longLines": 5,
-   "oversize": 12,
+   "oversize": 3,
    "longFunctions": 1
@@ -1315,3 +1315,3 @@
    "longLines": 10,
-   "oversize": 64,
+   "oversize": 55,
    "longFunctions": 2
@@ -1330,3 +1330,3 @@
    "longLines": 8,
-   "oversize": 304,
+   "oversize": 295,
    "longFunctions": 4
@@ -1335,3 +1335,3 @@
    "longLines": 5,
-   "oversize": 204,
+   "oversize": 195,
    "longFunctions": 1
@@ -1355,3 +1355,3 @@
    "longLines": 12,
-   "oversize": 48,
+   "oversize": 39,
    "longFunctions": 2
```

</details>

## 35d288e — chore(client): drop a translation for an error code the server never sends (review batch 13)

التاريخ: 2026-11-29

> MerchantStoreSwitcher mapped STORE_LIMIT_REACHED to «three stores», a fixed
> old limit; no server path sends that code (the limit is the plan's now, six
> on growth), and the server's own message already reaches the merchant
> through the last line. The three other codes it maps are all sent.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `client/src/components/MerchantStoreSwitcher.tsx` | عُدّل | 0 | 2 | 10–11 ← — |
| `docs/review/batch-13-cleanup.md` | عُدّل | 4 | 0 | — ← 48–51 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/client/src/components/MerchantStoreSwitcher.tsx b/client/src/components/MerchantStoreSwitcher.tsx
index a501f34..7c806ef 100644
--- a/client/src/components/MerchantStoreSwitcher.tsx
+++ b/client/src/components/MerchantStoreSwitcher.tsx
@@ -9,4 +9,2 @@ const slugPattern = /^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])?$/;
 function messageForError(error: ApiError, fallback: string) {
-  if (error.error?.code === "STORE_LIMIT_REACHED")
-    return "وصلت إلى الحد المؤقت المسموح به: ثلاثة متاجر.";
   if (error.error?.code === "DUPLICATE_STORE_SLUG")
diff --git a/docs/review/batch-13-cleanup.md b/docs/review/batch-13-cleanup.md
index 22a81fe..7102b99 100644
--- a/docs/review/batch-13-cleanup.md
+++ b/docs/review/batch-13-cleanup.md
@@ -47 +47,5 @@
 - الكود المكرّر: ٧٬٨٣١ ← ٧٬٦٥٩ سطراً.
+
+## ح-٥ — فرع لا يُبلغ: `STORE_LIMIT_REACHED`
+
+`MerchantStoreSwitcher.tsx` يترجم رمزاً لا يرسله الخادم في أيّ مكان («ثلاثة متاجر» — حدٌّ قديم ثابت؛ الحدّ اليوم من الخطّة، و`growth` ستّة). حين يبلغ التاجر حدّ خطّته يصله نصّ الخادم نفسه عبر السطر الأخير. حُذف الفرع؛ الرموز الثلاثة الباقية يرسلها الخادم.
```

</details>

## f84d71c — docs(review): batch 12 report — the tests: run, catch, and leave nothing behind

التاريخ: 2026-11-29

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `docs/review/README.md` | عُدّل | 1 | 0 | — ← 21 |
| `docs/review/batch-12-report.md` | أُضيف | 1452 | 0 | — ← 1–1452 |

هذا الكومِت غيّر ١٬٤٥٣ سطراً — كلّ سطر منها: `git show f84d71c`.

