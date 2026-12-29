/**
 * Every word `t()` can say, in one table: the type of its keys, and what a test reads. The running
 * client never imports it (G-10): each page brings the words it uses (index.ts, for-*.ts).
 */
import { arActivity } from "./ar-activity";
import { arAnalytics } from "./ar-analytics";
import { arApiKeys } from "./ar-api-keys";
import { arAuditFacts } from "./ar-audit-facts";
import { arBirthday } from "./ar-birthday";
import { arBrands } from "./ar-brands";
import { arBundles } from "./ar-bundles";
import { arBusinessType } from "./ar-business-type";
import { arCampaign } from "./ar-campaign";
import { arCancelOrder } from "./ar-cancel-order";
import { arCatalogList } from "./ar-catalog-list";
import { arCheckout } from "./ar-checkout";
import { arOrderReview } from "./ar-order-review";
import { arCommon } from "./ar-common";
import { arCosts } from "./ar-costs";
import { arCoupons } from "./ar-coupons";
import { arCouriers } from "./ar-couriers";
import { arCrash } from "./ar-crash";
import { arCustomerAuth } from "./ar-customer-auth";
import { arCustomerPurchases } from "./ar-customer-purchases";
import { arCustomers } from "./ar-customers";
import { arDashboard } from "./ar-dashboard";
import { arDeliveryAreas } from "./ar-delivery-areas";
import { arDeliveryRates } from "./ar-delivery-rates";
import { arDescription } from "./ar-description";
import { arDevices } from "./ar-devices";
import { arDigital } from "./ar-digital";
import { arDomains } from "./ar-domains";
import { arEmpty } from "./ar-empty";
import { arFieldNames } from "./ar-field-names";
import { arFreeDelivery } from "./ar-free-delivery";
import { arHelp } from "./ar-help";
import { arHelpMoney } from "./ar-help-money";
import { arHelpOrders } from "./ar-help-orders";
import { arHelpProducts } from "./ar-help-products";
import { arHelpStore } from "./ar-help-store";
import { arHome } from "./ar-home";
import { arHomePayments } from "./ar-home-payments";
import { arIdentity } from "./ar-identity";
import { arInvoice } from "./ar-invoice";
import { arLanding } from "./ar-landing";
import { arList } from "./ar-list";
import { arLoading } from "./ar-loading";
import { arManualForms } from "./ar-manual-forms";
import { arManualOrder } from "./ar-manual-order";
import { arMarketContent } from "./ar-market-content";
import { arMarketingChoice } from "./ar-marketing-choice";
import { arMarketCheckout } from "./ar-market-checkout";
import { arMarketMap } from "./ar-market-map";
import { arMarketPieces } from "./ar-market-pieces";
import { arMarketProfile } from "./ar-market-profile";
import { arMerchantCards } from "./ar-merchant-cards";
import { arMerchantMenu } from "./ar-merchant-menu";
import { arMerchantPages } from "./ar-merchant-pages";
import { arMerchantProfile } from "./ar-merchant-profile";
import { arNet } from "./ar-net";
import { arNotFound } from "./ar-not-found";
import { arOffer } from "./ar-offer";
import { arOnboarding } from "./ar-onboarding";
import { arOrderForm } from "./ar-order-form";
import { arOrderContact } from "./ar-order-contact";
import { arMarketRecover } from "./ar-market-recover";
import { arStoreSignIn } from "./ar-store-sign-in";
import { arMessageCredit } from "./ar-message-credit";
import { arMessageCreditLow } from "./ar-message-credit-low";
import { arNumberMark } from "./ar-number-mark";
import { arPhoneCode } from "./ar-phone-code";
import { arOrderList } from "./ar-order-list";
import { arOrderPage } from "./ar-order-page";
import { arOrderTerms } from "./ar-order-terms";
import { arOrderTermsMerchant } from "./ar-order-terms-merchant";
import { arOrders } from "./ar-orders";
import { arPickup } from "./ar-pickup";
import { arPickupMerchant } from "./ar-pickup-merchant";
import { arOwnerMenu } from "./ar-owner-menu";
import { arOwnerForms } from "./ar-owner-forms";
import { arOwnerHome } from "./ar-owner-home";
import { arOwnerPlans } from "./ar-owner-plans";
import { arPicker } from "./ar-picker";
import { arPlanGate } from "./ar-plan-gate";
import { arPlans } from "./ar-plans";
import { arPlatformActs } from "./ar-platform-acts";
import { arPlatformBrands } from "./ar-platform-brands";
import { arPlatformCustomers } from "./ar-platform-customers";
import { arPlatformDirectories } from "./ar-platform-directories";
import { arPlatformLight } from "./ar-platform-light";
import { arPlatformMonitoring } from "./ar-platform-monitoring";
import { arPlatformRewards } from "./ar-platform-rewards";
import { arPreorder } from "./ar-preorder";
import { arPrescription } from "./ar-prescription";
import { arProductNumbers } from "./ar-product-numbers";
import { arPinned } from "./ar-pinned";
import { arCategoryLook } from "./ar-category-look";
import { arStockCount } from "./ar-stock-count";
import { arStockTable } from "./ar-stock-table";
import { arPriceTable } from "./ar-price-table";
import { arProductForm } from "./ar-product-form";
import { arProductOptions } from "./ar-product-options";
import { arProductInsights } from "./ar-product-insights";
import { arProductSheet } from "./ar-product-sheet";
import { arMerchantPush } from "./ar-merchant-push";
import { arPush } from "./ar-push";
import { arPushBroadcast } from "./ar-push-broadcast";
import { arReelFilters } from "./ar-reel-filters";
import { arRecovery } from "./ar-recovery";
import { arRegistrations } from "./ar-registrations";
import { arReliability } from "./ar-reliability";
import { arReturnQueue } from "./ar-return-queue";
import { arReturns } from "./ar-returns";
import { arSale } from "./ar-sale";
import { arSecretOnce } from "./ar-secret-once";
import { arShell } from "./ar-shell";
import { arSignup } from "./ar-signup";
import { arSignupSurvey } from "./ar-signup-survey";
import { arStatus } from "./ar-status";
import { arStoreHelp } from "./ar-store-help";
import { arSubjects } from "./ar-subjects";
import { arStorefront } from "./ar-storefront";
import { arTeam } from "./ar-team";
import { arTeamPresence } from "./ar-team-presence";
import { arTestimonials } from "./ar-testimonials";
import { arTill } from "./ar-till";
import { arTillDay } from "./ar-till-day";
import { arTillReturn } from "./ar-till-return";
import { arTillPaper } from "./ar-till-paper";
import { arReceiptSettings } from "./ar-receipt-settings";
import { arTitles } from "./ar-titles";
import { arTrust } from "./ar-trust";
import { arVariantForm } from "./ar-variant-form";
import { arVariants } from "./ar-variants";
import { arVitals } from "./ar-vitals";
import { arWebhooks } from "./ar-webhooks";

export const ar = {
  ...arActivity,
  ...arAnalytics,
  ...arApiKeys,
  ...arAuditFacts,
  ...arBirthday,
  ...arBrands,
  ...arBundles,
  ...arBusinessType,
  ...arCampaign,
  ...arCancelOrder,
  ...arCatalogList,
  ...arCheckout,
  ...arOrderReview,
  ...arCommon,
  ...arCosts,
  ...arPriceTable,
  ...arStockTable,
  ...arStockCount,
  ...arCategoryLook,
  ...arPinned,
  ...arProductNumbers,
  ...arCoupons,
  ...arCouriers,
  ...arCrash,
  ...arCustomerAuth,
  ...arCustomerPurchases,
  ...arCustomers,
  ...arDashboard,
  ...arDeliveryAreas,
  ...arDeliveryRates,
  ...arFreeDelivery,
  ...arMarketCheckout,
  ...arDescription,
  ...arDevices,
  ...arDigital,
  ...arDomains,
  ...arEmpty,
  ...arFieldNames,
  ...arHelp,
  ...arHelpMoney,
  ...arHelpOrders,
  ...arHelpProducts,
  ...arHelpStore,
  ...arHome,
  ...arHomePayments,
  ...arIdentity,
  ...arInvoice,
  ...arLanding,
  ...arList,
  ...arLoading,
  ...arManualForms,
  ...arManualOrder,
  ...arMarketingChoice,
  ...arMarketContent,
  ...arMarketMap,
  ...arMarketPieces,
  ...arMarketProfile,
  ...arMerchantCards,
  ...arMerchantMenu,
  ...arMerchantPages,
  ...arMerchantProfile,
  ...arNet,
  ...arNotFound,
  ...arOffer,
  ...arOnboarding,
  ...arOrderForm,
  ...arOrderContact,
  ...arMarketRecover,
  ...arStoreSignIn,
  ...arMessageCredit,
  ...arMessageCreditLow,
  ...arNumberMark,
  ...arPhoneCode,
  ...arOrderList,
  ...arOrderPage,
  ...arOrders,
  ...arOrderTerms,
  ...arOrderTermsMerchant,
  ...arPickup,
  ...arPickupMerchant,
  ...arOwnerMenu,
  ...arOwnerForms,
  ...arOwnerHome,
  ...arOwnerPlans,
  ...arPicker,
  ...arPlanGate,
  ...arPlans,
  ...arPlatformActs,
  ...arPlatformBrands,
  ...arPlatformCustomers,
  ...arPlatformDirectories,
  ...arPlatformLight,
  ...arPlatformMonitoring,
  ...arPlatformRewards,
  ...arPreorder,
  ...arPrescription,
  ...arProductForm,
  ...arProductOptions,
  ...arProductInsights,
  ...arProductSheet,
  ...arMerchantPush,
  ...arPush,
  ...arPushBroadcast,
  ...arReelFilters,
  ...arRecovery,
  ...arRegistrations,
  ...arReliability,
  ...arReturnQueue,
  ...arReturns,
  ...arSale,
  ...arSecretOnce,
  ...arShell,
  ...arSignup,
  ...arSignupSurvey,
  ...arStatus,
  ...arStoreHelp,
  ...arStorefront,
  ...arSubjects,
  ...arTeam,
  ...arTeamPresence,
  ...arTestimonials,
  ...arTill,
  ...arTillPaper,
  ...arTillReturn,
  ...arTillDay,
  ...arReceiptSettings,
  ...arTitles,
  ...arTrust,
  ...arVariantForm,
  ...arVariants,
  ...arVitals,
  ...arWebhooks,
} as const;

export type MessageKey = keyof typeof ar;
