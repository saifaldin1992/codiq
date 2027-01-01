/**
 * G-20 — every screen behind the merchant's menu; merchant-screens.tsx says which path opens which.
 * Each one's code is asked for when it is first opened, so the dashboard itself opens light.
 */
import { lazyScreen } from "@/lib/lazy-page";

export const AbandonedCartsPanel = lazyScreen(
  () => import("@/components/AbandonedCartsPanel"),
  "AbandonedCartsPanel"
);
export const InventorySection = lazyScreen(
  () => import("@/components/catalog/inventory"),
  "InventorySection"
);
export const InventoryMovementsPanel = lazyScreen(
  () => import("@/components/InventoryMovementsPanel"),
  "InventoryMovementsPanel"
);
export const StockCount = lazyScreen(
  () => import("@/components/stock-count/StockCount"),
  "StockCount"
);
export const PriceTable = lazyScreen(
  () => import("@/components/price-table/PriceTable"),
  "PriceTable"
);
export const AccountSecurityPanel = lazyScreen(
  () => import("@/components/AccountSecurityPanel"),
  "AccountSecurityPanel"
);
export const ActivityLog = lazyScreen(() => import("@/components/ActivityLog"), "ActivityLog");
export const ApiKeysPanel = lazyScreen(
  () => import("@/components/api-keys/ApiKeysPanel"),
  "ApiKeysPanel"
);
export const CouponsManager = lazyScreen(
  () => import("@/components/CouponsManager"),
  "CouponsManager"
);
export const CustomerGroupsScreen = lazyScreen(
  () => import("@/components/customers/groups-bar"),
  "CustomerGroupsScreen"
);
export const CustomerReliabilityPanel = lazyScreen(
  () => import("@/components/reliability/CustomerReliabilityPanel"),
  "CustomerReliabilityPanel"
);
export const CustomersDirectory = lazyScreen(
  () => import("@/components/CustomersDirectory"),
  "CustomersDirectory"
);
export const DeliveryCenter = lazyScreen(
  () => import("@/components/DeliveryCenter"),
  "DeliveryCenter"
);
export const DeliveryRatesManager = lazyScreen(
  () => import("@/components/DeliveryRatesManager"),
  "DeliveryRatesManager"
);
export const DeliveryStagesCard = lazyScreen(
  () => import("@/components/DeliveryStagesCard"),
  "DeliveryStagesCard"
);
export const DomainPanel = lazyScreen(
  () => import("@/components/domains/DomainPanel"),
  "DomainPanel"
);
export const IdentityCard = lazyScreen(
  () => import("@/components/identity/IdentityCard"),
  "IdentityCard"
);
export const InvoiceCustomizer = lazyScreen(
  () => import("@/components/order-print/invoice-customizer"),
  "InvoiceCustomizer"
);
export const LateDaysCard = lazyScreen(
  () => import("@/components/home/LateDaysCard"),
  "LateDaysCard"
);
export const LoyaltySettingsCard = lazyScreen(
  () => import("@/components/LoyaltySettingsCard"),
  "LoyaltySettingsCard"
);
export const ManualCustomerForm = lazyScreen(
  () => import("@/components/ManualCustomerForm"),
  "ManualCustomerForm"
);
export const ManualOrderForm = lazyScreen(
  () => import("@/components/manual-order/form"),
  "ManualOrderForm"
);
export const MarketCatalogPanel = lazyScreen(
  () => import("@/components/MarketCatalogPanel"),
  "MarketCatalogPanel"
);
export const MarketDealsPanel = lazyScreen(
  () => import("@/components/MarketDealsPanel"),
  "MarketDealsPanel"
);
export const MarketingIntegrationsPanel = lazyScreen(
  () => import("@/components/MarketingIntegrationsPanel"),
  "MarketingIntegrationsPanel"
);
export const MarketProfilePanel = lazyScreen(
  () => import("@/components/MarketProfilePanel"),
  "MarketProfilePanel"
);
export const MarketReelsPanel = lazyScreen(
  () => import("@/components/MarketReelsPanel"),
  "MarketReelsPanel"
);
export const MerchantAnalytics = lazyScreen(
  () => import("@/components/MerchantAnalytics"),
  "MerchantAnalytics"
);
export const MerchantCodiqMessages = lazyScreen(
  () => import("@/components/MerchantCodiqMessages"),
  "MerchantCodiqMessages"
);
export const MerchantConfigPanel = lazyScreen(
  () => import("@/components/MerchantConfigPanel"),
  "MerchantConfigPanel"
);
export const MerchantFinancePanel = lazyScreen(
  () => import("@/components/MerchantFinancePanel"),
  "MerchantFinancePanel"
);
export const MerchantCredit = lazyScreen(
  () => import("@/components/message-credit/MerchantCredit"),
  "MerchantCredit"
);
export const MerchantMonthlyReport = lazyScreen(
  () => import("@/components/MerchantMonthlyReport"),
  "MerchantMonthlyReport"
);
export const MerchantPaymentsPanel = lazyScreen(
  () => import("@/components/MerchantPaymentsPanel"),
  "MerchantPaymentsPanel"
);
export const MerchantServicesPanel = lazyScreen(
  () => import("@/components/MerchantServicesPanel"),
  "MerchantServicesPanel"
);
export const MerchantTeamPanel = lazyScreen(
  () => import("@/components/MerchantTeamPanel"),
  "MerchantTeamPanel"
);
export const MerchantTotpCard = lazyScreen(
  () => import("@/components/MerchantTotpCard"),
  "MerchantTotpCard"
);
export const MerchantPushCard = lazyScreen(
  () => import("@/components/push/MerchantPushCard"),
  "MerchantPushCard"
);
export const NotificationCenter = lazyScreen(
  () => import("@/components/NotificationCenter"),
  "NotificationCenter"
);
export const PosDevicesPanel = lazyScreen(
  () => import("@/components/PosDevicesPanel"),
  "PosDevicesPanel"
);
export const ProductCatalogManager = lazyScreen(
  () => import("@/components/ProductCatalogManager"),
  "ProductCatalogManager"
);
export const PushBroadcastPanel = lazyScreen(
  () => import("@/components/push/PushBroadcastPanel"),
  "PushBroadcastPanel"
);
export const ReturnsQueue = lazyScreen(() => import("@/components/ReturnsQueue"), "ReturnsQueue");
export const ReviewModeration = lazyScreen(
  () => import("@/components/ReviewModeration"),
  "ReviewModeration"
);
export const RoadmapPanel = lazyScreen(() => import("@/components/RoadmapPanel"), "RoadmapPanel");
export const StockForecastPanel = lazyScreen(
  () => import("@/components/StockForecastPanel"),
  "StockForecastPanel"
);
export const CustomerPrivacyPanel = lazyScreen(
  () => import("@/components/privacy/CustomerPrivacyPanel"),
  "CustomerPrivacyPanel"
);
export const StoreBrandsManager = lazyScreen(
  () => import("@/components/catalog/brands"),
  "StoreBrandsManager"
);
export const StoreBundlesManager = lazyScreen(
  () => import("@/components/catalog/bundles"),
  "StoreBundlesManager"
);
export const StoreCollectionsPanel = lazyScreen(
  () => import("@/components/StoreCollectionsPanel"),
  "StoreCollectionsPanel"
);
export const StoreCouriersCard = lazyScreen(
  () => import("@/components/StoreCouriersCard"),
  "StoreCouriersCard"
);
export const StoreLookPanel = lazyScreen(
  () => import("@/components/store-look/StoreLookPanel"),
  "StoreLookPanel"
);
export const StorefrontSettingsPanel = lazyScreen(
  () => import("@/components/StorefrontSettingsPanel"),
  "StorefrontSettingsPanel"
);
export const StoreMessagesWorkspace = lazyScreen(
  () => import("@/components/StoreMessagesWorkspace"),
  "StoreMessagesWorkspace"
);
export const StorePagesPanel = lazyScreen(
  () => import("@/components/StorefrontSettingsPanel"),
  "StorePagesPanel"
);
export const StoresManager = lazyScreen(
  () => import("@/components/StoresManager"),
  "StoresManager"
);
export const StoreTeamManager = lazyScreen(
  () => import("@/components/StoreTeamManager"),
  "StoreTeamManager"
);
export const SubscriptionPanel = lazyScreen(
  () => import("@/components/SubscriptionPanel"),
  "SubscriptionPanel"
);
export const SupportTicketsWorkspace = lazyScreen(
  () => import("@/components/SupportTicketsWorkspace"),
  "SupportTicketsWorkspace"
);
export const TeamMessages = lazyScreen(() => import("@/components/TeamMessages"), "TeamMessages");
export const TrashBin = lazyScreen(() => import("@/components/TrashBin"), "TrashBin");
export const WebhooksPanel = lazyScreen(
  () => import("@/components/webhooks/WebhooksPanel"),
  "WebhooksPanel"
);
