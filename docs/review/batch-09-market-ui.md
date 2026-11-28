# سجلّ الدفعة ٩ — واجهة السوق وأدوات الواجهة

قائمة الفحص في [README.md](README.md). كلّ ملفّ يُقرأ كاملاً؛ سطره هنا يُحدَّث عند الانتهاء منه.
النطاق (الخطّة §٣، الدفعة ٩): واجهة السوق `client/src/market/`، وأدوات الواجهة `lib/` و`hooks/` و`contexts/` و`config/`، و`App.tsx` و`main.tsx` و`const.ts`، و`shared/`. 91 ملفّاً، 18,203 سطراً.
ما يُقسَّم: ما فوق ٣٠٠ سطر ويحتاج إصلاحاً — نقلٌ حرفيّ في كومِت مستقلّ قبل الإصلاح.

| الملفّ | الأسطر | قُرئ في | النتائج |
|---|---|---|---|
| `client/src/market/pages/MarketAccountPages.tsx` | 1084 | 2026-11-28 (كاملاً) | الرمز يُفحص في الخادم وحده؛ حدّ الصورة الرمزيّة ٥ ميغابايت كالخادم |
| `client/src/lib/storefront-api.ts` | 820 | 2026-11-28 (كاملاً) | عميل المتجر: الأخطاء بالعربيّة، والتحويل بعد الدخول مفحوص في الصفحة |
| `client/src/market/pages/MarketHelpPages.tsx` | 741 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/config/navigation.ts` | 730 | 2026-11-28 (كاملاً) | مصدر القوائم الواحد؛ الصلاحيّات مرآة الخادم (حرّاس `platform:nav` و`screens`) |
| `client/src/lib/till-queue.ts` | 699 | 2026-11-28 (كاملاً) | الحمولة تُعاد كما هي، والإرسال طابور واحد بالترتيب، ورفض الجلسة يوقف الطابور ولا يحذف بيعة؛ الإعادة من تبويبين آمنة بعدم تكرار الخادم |
| `client/src/market/pages/MarketProductPage.tsx` | 614 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketWheelPage.tsx` | 604 | 2026-11-28 (كاملاً) | اللفّة معطّلة أثناء الدوران، والخادم يقفل المتسوّق (الدفعة ٦) |
| `client/src/market/pages/MarketTicketsPages.tsx` | 596 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/components/OrderAfterSales.tsx` | 593 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketCheckoutPage.tsx` | 581 | 2026-11-28 (كاملاً) | المجموع من ملخّص الخادم؛ مفتاح عدم تكرار للصفحة؛ رابط بوّابة الدفع من الخادم (الدفعة ٢) |
| `client/src/market/pages/MarketRewardsPages.tsx` | 580 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketStorePage.tsx` | 574 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketMapPages.tsx` | 531 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/components/ProductBrowser.tsx` | 415 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/password-strength.ts` | 412 | 2026-11-28 (كاملاً) | مرآة قاعدة كلمة المرور في الخادم (حارس `password:mirror`) |
| `client/src/market/pages/MarketHomePage.tsx` | 384 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketReelsPage.tsx` | 377 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketCampaignPage.tsx` | 314 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketStoresPage.tsx` | 302 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/orders/detail.tsx` | 295 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/engineering-roadmap-data.ts` | 295 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/App.tsx` | 295 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketCartPage.tsx` | 294 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketPartnerPages.tsx` | 259 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/landing-motion.ts` | 258 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketSectionPages.tsx` | 226 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/map/StoreMap.tsx` | 220 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/storefront-pixels.ts` | 214 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketSearchPage.tsx` | 212 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/LocationPicker.tsx` | 204 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `shared/search/arabic-normalize.ts` | 199 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/components/InstalmentChooser.tsx` | 195 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/config/platform-staff-navigation.ts` | 191 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketImageSearchPage.tsx` | 189 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/MarketShell.tsx` | 177 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketPayPage.tsx` | 166 | 2026-11-28 (كاملاً) | يستطلع حالة الدفع كلّ ٤ ثوانٍ ما دامت «معلّقة» أو «فاشلة» — الفاشلة قد تصير مدفوعة بتأكيد متأخّر حتّى تنتهي |
| `client/src/market/pages/orders/ratings.tsx` | 148 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketCategoryPage.tsx` | 135 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/market-products.ts` | 126 | 2026-11-28 (كاملاً) | التخزين المحلّيّ محميّ بـtry |
| `client/src/market/pages/orders/list.tsx` | 123 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/components/BannerCarousel.tsx` | 123 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/MarketApp.tsx` | 122 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/orders/parts.tsx` | 117 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/components/StoreCards.tsx` | 116 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/market-favourites.ts` | 106 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/components/ProductCard.tsx` | 101 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/market-shopper.ts` | 99 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/market-types.ts` | 96 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/components/StoreBadges.tsx` | 90 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/market-cart.ts` | 83 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/category-tree.ts` | 79 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketStoreReviewsPage.tsx` | 77 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/components/FavouriteButtons.tsx` | 74 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/platform-contact.ts` | 74 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/hooks/useComposition.ts` | 74 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/baghdad-time.ts` | 68 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/components/RankingSheet.tsx` | 66 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/use-market-stores.ts` | 65 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/contexts/ThemeContext.tsx` | 64 | 2026-11-28 (كاملاً) | ملاحظة: التخزين بلا try — لكنّ التبديل غير مفعَّل في أيّ مكان (كود ميّت للدفعة ١٣) |
| `client/src/market/use-market-list.ts` | 63 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketCategoriesPage.tsx` | 61 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/market-location.ts` | 61 | 2026-11-28 (كاملاً) | التخزين المحلّيّ محميّ بـtry |
| `client/src/hooks/usePlatformBrand.ts` | 58 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/use-reorder.ts` | 57 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/governorates.ts` | 54 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/main.tsx` | 53 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/components/DeliveryToMe.tsx` | 52 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/paged-list.ts` | 52 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/error-text.ts` | 52 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketStoreProductsPage.tsx` | 48 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/components/CodeEntry.tsx` | 48 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/components/StoreShelf.tsx` | 46 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/market-api.ts` | 45 | 2026-11-28 (كاملاً) | طلب واحد للسوق: same-origin، والخطأ بالعربيّة؛ الجغرافيا تُحمَّل مرّة وتُعاد عند الفشل |
| `client/src/market/market-geo.ts` | 43 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/market-links.ts` | 36 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/components/Countdown.tsx` | 34 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/components/ProductShelf.tsx` | 33 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/MarketEmptyState.tsx` | 33 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/dashboard-api.ts` | 32 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/till-sw.ts` | 25 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketNotFoundPage.tsx` | 23 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/price-label.ts` | 22 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/market-error.ts` | 20 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/oldest-first-list.ts` | 20 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/hooks/usePersistFn.ts` | 20 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/hooks/useMobile.tsx` | 19 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/market-photo.ts` | 10 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/market/pages/MarketOrdersPages.tsx` | 8 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/lib/utils.ts` | 6 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `shared/const.ts` | 2 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |
| `client/src/const.ts` | 1 | 2026-11-28 (كاملاً) | قُرئ: الطلبات same-origin والأخطاء بالعربيّة؛ حرّاس الدفعة ٧ تمرّ عليه؛ لا نتيجة |

## النتائج

(تُضاف بالترتيب الذي تُكتشف به: ح = حرج، م = مهمّ، ت = تحسين، ر = ترتيب)

لا نتيجة تحتاج إصلاحاً في هذه الدفعة: مسارات المال (دفع السوق، طابور الكاشير) مبنيّة من أرقام الخادم وبعدم تكرار، والطلبات كلّها same-origin،
والتخزين المحلّيّ محميّ، وكلّ مؤقّت يُنظَّف. حرّاس الدفعة ٧ (توقيت بغداد، الصفحات المقسّمة، المكوّنات) تمرّ على كلّ الملفّات.

### ملاحظات
- **عرض التواريخ:** ١٨٥ موضعاً في الواجهة يعرض التاريخ بمنطقة المتصفّح (`toLocaleString("ar-IQ")` بلا `timeZone`). في العراق هو توقيت
  بغداد؛ في متصفّح خارجه يختلف اليوم والساعة المعروضان. تحويلها كلّها إلى `timeZone: "Asia/Baghdad"` يتّسق مع قرار المالك — اقتراح
  ينتظر موافقته (تغيير آليّ واسع).
- `ThemeContext`: مسار التبديل وتخزينه بلا try غير مستعمل — للدفعة ١٣.
