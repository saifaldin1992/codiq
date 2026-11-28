# سجلّ الدفعة ٧ — مكوّنات الواجهة

قائمة الفحص في [README.md](README.md). كلّ ملفّ يُقرأ كاملاً؛ سطره هنا يُحدَّث عند الانتهاء منه.
النطاق (الخطّة §٣، الدفعة ٧): مكوّنات لوحتي التاجر والمالك في `client/src/components/` (ومنها `landing/`) و`client/src/dashboard/`. 102 ملفّاً، 37,430 سطراً — أكثر من تقدير الخطّة (≈ ١٥٬٩٠٠) لأنّ لوحات السوق أُضيفت بعد كتابتها.
خارج النطاق: مكتبة المكوّنات الجاهزة `components/ui/` (الدفعة ١٠)، وواجهة السوق `client/src/market/` وأدوات الواجهة `lib/` و`hooks/` و`contexts/` و`config/` (الدفعة ٩)، والصفحات (الدفعة ٨).
ما يُقسَّم: `OrderWorkspace.tsx` (المسمّى في الخطّة)، وكلّ ملفّ فوق ٣٠٠ سطر يحتاج إصلاحاً — نقلٌ حرفيّ في كومِت مستقلّ قبل الإصلاح.

| الملفّ | الأسطر | قُرئ في | النتائج |
|---|---|---|---|
| `client/src/components/OrderWorkspace.tsx` | 2422 | — | لم يُقرأ |
| `client/src/components/ProductCatalogManager.tsx` | 1508 | — | لم يُقرأ |
| `client/src/components/StorefrontSettingsPanel.tsx` | 1426 | — | لم يُقرأ |
| `client/src/components/PlatformMarketContentPanel.tsx` | 1325 | — | لم يُقرأ |
| `client/src/components/MerchantHome.tsx` | 1072 | — | لم يُقرأ |
| `client/src/components/StoresManager.tsx` | 849 | — | لم يُقرأ |
| `client/src/components/OwnerAccountPanels.tsx` | 834 | — | لم يُقرأ |
| `client/src/components/PlatformServicesPanel.tsx` | 810 | — | لم يُقرأ |
| `client/src/components/DeleteConfirmSheet.tsx` | 735 | — | لم يُقرأ |
| `client/src/components/PlatformMaintenancePanel.tsx` | 726 | — | لم يُقرأ |
| `client/src/components/TrashBin.tsx` | 712 | — | لم يُقرأ |
| `client/src/components/VariantManager.tsx` | 703 | — | لم يُقرأ |
| `client/src/components/StorefrontShell.tsx` | 686 | — | لم يُقرأ |
| `client/src/components/PlatformTeamManager.tsx` | 686 | — | لم يُقرأ |
| `client/src/components/MerchantAnalytics.tsx` | 640 | — | لم يُقرأ |
| `client/src/components/PlatformMarketSupportPanel.tsx` | 619 | — | لم يُقرأ |
| `client/src/components/StoreTeamManager.tsx` | 610 | — | لم يُقرأ |
| `client/src/components/MarketCatalogPanel.tsx` | 604 | — | لم يُقرأ |
| `client/src/components/MarketProfilePanel.tsx` | 586 | — | لم يُقرأ |
| `client/src/components/PlatformMarketCampaignsPanel.tsx` | 571 | — | لم يُقرأ |
| `client/src/components/NotificationCenter.tsx` | 545 | — | لم يُقرأ |
| `client/src/components/CouponsManager.tsx` | 541 | — | لم يُقرأ |
| `client/src/components/PlansManager.tsx` | 512 | — | لم يُقرأ |
| `client/src/components/PosDevicesPanel.tsx` | 511 | — | لم يُقرأ |
| `client/src/components/PlatformMarketWheelPanel.tsx` | 510 | — | لم يُقرأ |
| `client/src/components/FinanceCenter.tsx` | 508 | — | لم يُقرأ |
| `client/src/components/SupportTicketsWorkspace.tsx` | 472 | — | لم يُقرأ |
| `client/src/components/AbandonedCartsPanel.tsx` | 445 | — | لم يُقرأ |
| `client/src/components/DeliveryCenter.tsx` | 393 | — | لم يُقرأ |
| `client/src/components/AccountSecurityPanel.tsx` | 390 | — | لم يُقرأ |
| `client/src/components/MerchantsDirectory.tsx` | 389 | — | لم يُقرأ |
| `client/src/components/OrderPrintSheet.tsx` | 383 | — | لم يُقرأ |
| `client/src/components/PlatformMarketPanel.tsx` | 376 | — | لم يُقرأ |
| `client/src/components/MerchantCommandPalette.tsx` | 369 | — | لم يُقرأ |
| `client/src/components/PlatformStoresDirectory.tsx` | 357 | — | لم يُقرأ |
| `client/src/components/CustomersDirectory.tsx` | 330 | — | لم يُقرأ |
| `client/src/components/ProductReviews.tsx` | 325 | — | لم يُقرأ |
| `client/src/components/ReturnInspectionCard.tsx` | 323 | — | لم يُقرأ |
| `client/src/components/ActivityLog.tsx` | 321 | — | لم يُقرأ |
| `client/src/components/PlatformMarketCouponsPanel.tsx` | 315 | — | لم يُقرأ |
| `client/src/components/ProductShareCard.tsx` | 309 | — | لم يُقرأ |
| `client/src/components/OwnerHome.tsx` | 307 | — | لم يُقرأ |
| `client/src/components/PlatformPulse.tsx` | 300 | — | لم يُقرأ |
| `client/src/components/MerchantStoreSwitcher.tsx` | 292 | — | لم يُقرأ |
| `client/src/components/landing/DeviceShowcase.tsx` | 284 | — | لم يُقرأ |
| `client/src/components/ReturnsQueue.tsx` | 284 | — | لم يُقرأ |
| `client/src/components/MerchantMonthlyReport.tsx` | 280 | — | لم يُقرأ |
| `client/src/components/StorefrontFooter.tsx` | 276 | — | لم يُقرأ |
| `client/src/components/LoyaltySettingsCard.tsx` | 267 | — | لم يُقرأ |
| `client/src/components/MarketDealsPanel.tsx` | 264 | — | لم يُقرأ |
| `client/src/components/MarketReelsPanel.tsx` | 260 | — | لم يُقرأ |
| `client/src/components/MerchantFinancePanel.tsx` | 259 | — | لم يُقرأ |
| `client/src/components/UpgradeRequestsPanel.tsx` | 254 | — | لم يُقرأ |
| `client/src/components/MerchantConfigPanel.tsx` | 252 | — | لم يُقرأ |
| `client/src/components/MarketingIntegrationsPanel.tsx` | 251 | — | لم يُقرأ |
| `client/src/components/MerchantPaymentsPanel.tsx` | 248 | — | لم يُقرأ |
| `client/src/components/ReviewModeration.tsx` | 247 | — | لم يُقرأ |
| `client/src/components/StoreVerificationPanel.tsx` | 245 | — | لم يُقرأ |
| `client/src/components/RegistrationCenter.tsx` | 243 | — | لم يُقرأ |
| `client/src/components/SubscriptionPanel.tsx` | 238 | — | لم يُقرأ |
| `client/src/components/MerchantOnboarding.tsx` | 237 | — | لم يُقرأ |
| `client/src/components/DeliveryRatesManager.tsx` | 226 | — | لم يُقرأ |
| `client/src/components/InventoryMovementsPanel.tsx` | 207 | — | لم يُقرأ |
| `client/src/components/StoreMessagingCapsPanel.tsx` | 201 | — | لم يُقرأ |
| `client/src/components/ReturnInspectionHistory.tsx` | 193 | — | لم يُقرأ |
| `client/src/components/PlatformMarketReelsPanel.tsx` | 193 | — | لم يُقرأ |
| `client/src/components/PlatformConfigPanel.tsx` | 192 | — | لم يُقرأ |
| `client/src/components/DashboardOverview.tsx` | 192 | — | لم يُقرأ |
| `client/src/components/PlatformMarketPaymentsPanel.tsx` | 166 | — | لم يُقرأ |
| `client/src/components/PlatformSettingsPanel.tsx` | 165 | — | لم يُقرأ |
| `client/src/components/MerchantServicesPanel.tsx` | 163 | — | لم يُقرأ |
| `client/src/components/SubscriptionsManager.tsx` | 160 | — | لم يُقرأ |
| `client/src/components/landing/PanelDiagram.tsx` | 159 | — | لم يُقرأ |
| `client/src/components/PlatformLogoSection.tsx` | 159 | — | لم يُقرأ |
| `client/src/components/LoyaltyRedeem.tsx` | 159 | — | لم يُقرأ |
| `client/src/dashboard/merchant-screens.tsx` | 157 | — | لم يُقرأ |
| `client/src/components/StorefrontProvider.tsx` | 152 | — | لم يُقرأ |
| `client/src/components/MerchantWalletCard.tsx` | 152 | — | لم يُقرأ |
| `client/src/components/EmailComplaintsSection.tsx` | 148 | — | لم يُقرأ |
| `client/src/components/MerchantAvailabilityBanner.tsx` | 146 | — | لم يُقرأ |
| `client/src/components/AttributesEditor.tsx` | 146 | — | لم يُقرأ |
| `client/src/components/AddressForm.tsx` | 144 | — | لم يُقرأ |
| `client/src/components/StockForecastPanel.tsx` | 134 | — | لم يُقرأ |
| `client/src/components/landing/HeroMotif.tsx` | 132 | — | لم يُقرأ |
| `client/src/components/PlatformMarketImageIndexPanel.tsx` | 130 | — | لم يُقرأ |
| `client/src/components/landing/Faq.tsx` | 116 | — | لم يُقرأ |
| `client/src/components/ManualMerchantForm.tsx` | 112 | — | لم يُقرأ |
| `client/src/components/PlatformModulesPanel.tsx` | 104 | — | لم يُقرأ |
| `client/src/components/ProductCard.tsx` | 102 | — | لم يُقرأ |
| `client/src/components/ProductRail.tsx` | 98 | — | لم يُقرأ |
| `client/src/components/ManualCustomerForm.tsx` | 93 | — | لم يُقرأ |
| `client/src/components/WishlistButton.tsx` | 89 | — | لم يُقرأ |
| `client/src/components/GuestPasswordCard.tsx` | 88 | — | لم يُقرأ |
| `client/src/components/DemoBanner.tsx` | 86 | — | لم يُقرأ |
| `client/src/components/BoughtTogether.tsx` | 86 | — | لم يُقرأ |
| `client/src/components/RoadmapPanel.tsx` | 78 | — | لم يُقرأ |
| `client/src/components/BrandMark.tsx` | 73 | — | لم يُقرأ |
| `client/src/components/StorefrontStates.tsx` | 70 | — | لم يُقرأ |
| `client/src/components/landing/OrderRail.tsx` | 61 | — | لم يُقرأ |
| `client/src/components/LoadMoreButton.tsx` | 60 | — | لم يُقرأ |
| `client/src/components/ErrorBoundary.tsx` | 59 | — | لم يُقرأ |
| `client/src/components/landing/Reveal.tsx` | 43 | — | لم يُقرأ |

## النتائج

(تُضاف بالترتيب الذي تُكتشف به: ح = حرج، م = مهمّ، ت = تحسين، ر = ترتيب)

### ملاحظات
