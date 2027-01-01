/**
 * THE MODULE REGISTRY — the one list of everything the platform mounts.
 *
 * To add a feature: create `src/modules/<id>/index.ts` exporting a
 * `defineModule({...})`, then add it to `EXTENSION_MODULES` below. That is the
 * whole integration. See `src/modules/README.md`.
 */
import type { Express } from "express";
import { CORE_MODULES } from "./core-modules.js";
import type { PlatformModule } from "./platform-module.js";
import { domainEvents, type DomainEventBus } from "../events/domain-events.js";
import { platformModulesModule } from "./platform-modules/index.js";
import { dataCellsModule } from "./data-cells/index.js";
import { marketGeoModule } from "./market-geo/index.js";
import { marketStoresModule } from "./market-stores/index.js";
import { marketCatalogModule } from "./market-catalog/index.js";
import { marketHomeModule } from "./market-home/index.js";
import { marketAccountModule } from "./market-account/index.js";
import { marketCartModule } from "./market-cart/index.js";
import { marketOrdersModule } from "./market-orders/index.js";
import { marketHelpModule } from "./market-help/index.js";
import { platformIdentityModule } from "./platform-identity/index.js";
import { brandAgencyModule } from "./brand-agency/index.js";
import { categoryLookModule } from "./category-look/index.js";
import { storeLookModule } from "./store-look/index.js";
import { platformLegalModule } from "./platform-legal/index.js";
import { marketSupportModule } from "./market-support/index.js";
import { marketCampaignsModule } from "./market-campaigns/index.js";
import { marketRewardsModule } from "./market-rewards/index.js";
import { marketWheelModule } from "./market-wheel/index.js";
import { marketReelsModule } from "./market-reels/index.js";
import { marketVisualModule } from "./market-visual/index.js";
import { marketPaymentsModule } from "./market-payments/index.js";
import { marketPartnerModule } from "./market-partner/index.js";
import { messagingModule } from "./messaging/index.js";
import { merchantTeamModule } from "./merchant-team/index.js";
import { storeCollectionsModule } from "./store-collections/index.js";
import { productPreviewsModule } from "./product-previews/index.js";
import { linkSharingModule } from "./link-sharing/index.js";
import { adsCatalogModule } from "./ads-catalog/index.js";
import { metaPurchasesModule } from "./meta-purchases/index.js";
import { deliveryRatesModule } from "./delivery-rates/index.js";
import { customerReliabilityModule } from "./customer-reliability/index.js";
import { platformCustomersModule } from "./platform-customers/index.js";
import { merchantSecurityModule } from "./merchant-security/index.js";
import { emailChangeModule } from "./email-change/index.js";
import { customerErasureModule } from "./customer-erasure/index.js";
import { tillModule } from "./till/index.js";
import { productCostsModule } from "./product-costs/index.js";
import { merchantIndicatorsModule } from "./merchant-indicators/index.js";
import { deliveryStagesModule } from "./delivery-stages/index.js";
import { customerGroupsModule } from "./customer-groups/index.js";
import { customerBirthdayModule } from "./customer-birthday/index.js";
import { marketingChoiceModule } from "./marketing-choice/index.js";
import { returnPolicyModule } from "./return-policy/index.js";
import { storeCouriersModule } from "./store-couriers/index.js";
import { merchantProfileModule } from "./merchant-profile/index.js";
import { storeRolesModule } from "./store-roles/index.js";
import { storeExportModule } from "./store-export/index.js";
import { productInsightsModule } from "./product-insights/index.js";
import { productNumbersModule } from "./product-numbers/index.js";
import { digitalProductsModule } from "./digital-products/index.js";
import { platformMailModule } from "./platform-mail/index.js";
import { invoiceSettingsModule } from "./invoice-settings/index.js";
import { customerInvoiceModule } from "./customer-invoice/index.js";
import { storeBrandsModule } from "./store-brands/index.js";
import { platformBrandsModule } from "./platform-brands/index.js";
import { planSwitchesModule } from "./plan-switches/index.js";
import { platformLandingModule } from "./platform-landing/index.js";
import { stockCountModule } from "./stock-count/index.js";
import { stockTableModule } from "./stock-table/index.js";
import { priceTableModule } from "./price-table/index.js";
import { productOptionsModule } from "./product-options/index.js";
import { productSaleModule } from "./product-sale/index.js";
import { productImagesModule } from "./product-images/index.js";
import { merchantAttentionModule } from "./merchant-attention/index.js";
import { orderBoardModule } from "./order-board/index.js";
import { orderContactModule } from "./order-contact/index.js";
import { messageCreditModule } from "./message-credit/index.js";
import { customerSignInModule } from "./customer-sign-in/index.js";
import { phoneCodesModule } from "./phone-codes/index.js";
import { manualOrdersModule } from "./manual-orders/index.js";
import { landingOrdersModule } from "./landing-orders/index.js";
import { productBundlesModule } from "./product-bundles/index.js";
import { storeIdentityModule } from "./store-identity/index.js";
import { platformMonitoringModule } from "./platform-monitoring/index.js";
import { jobClockModule } from "./job-clock/index.js";
import { webVitalsModule } from "./web-vitals/index.js";
import { pushNotificationsModule } from "./push-notifications/index.js";
import { apiKeysModule } from "./api-keys/index.js";
import { storeWebhooksModule } from "./store-webhooks/index.js";
import { platformStatusModule } from "./platform-status/index.js";
import { storeDomainsModule } from "./store-domains/index.js";

/** New modules, appended after the core so the core's matching order never moves. */
export const EXTENSION_MODULES: readonly PlatformModule[] = [
  platformModulesModule,
  dataCellsModule,
  marketGeoModule,
  marketStoresModule,
  marketCatalogModule,
  marketHomeModule,
  marketAccountModule,
  marketCartModule,
  marketOrdersModule,
  marketHelpModule,
  marketSupportModule,
  marketCampaignsModule,
  marketRewardsModule,
  marketWheelModule,
  marketReelsModule,
  marketVisualModule,
  marketPaymentsModule,
  marketPartnerModule,
  platformIdentityModule,
  storeLookModule,
  brandAgencyModule,
  categoryLookModule,
  platformLegalModule,
  messagingModule,
  merchantTeamModule,
  storeCollectionsModule,
  productPreviewsModule,
  linkSharingModule,
  adsCatalogModule,
  metaPurchasesModule,
  deliveryRatesModule,
  customerReliabilityModule,
  platformCustomersModule,
  merchantSecurityModule,
  emailChangeModule,
  customerErasureModule,
  productCostsModule,
  tillModule,
  merchantIndicatorsModule,
  orderBoardModule,
  orderContactModule,
  manualOrdersModule,
  landingOrdersModule,
  productBundlesModule,
  storeIdentityModule,
  webVitalsModule,
  pushNotificationsModule,
  apiKeysModule,
  storeWebhooksModule,
  platformStatusModule,
  jobClockModule,
  storeDomainsModule,
  merchantAttentionModule,
  invoiceSettingsModule,
  customerInvoiceModule,
  storeBrandsModule,
  platformBrandsModule,
  planSwitchesModule,
  platformLandingModule,
  productOptionsModule,
  priceTableModule,
  stockTableModule,
  stockCountModule,
  productSaleModule,
  productImagesModule,
  deliveryStagesModule,
  customerGroupsModule,
  customerBirthdayModule,
  marketingChoiceModule,
  returnPolicyModule,
  storeCouriersModule,
  merchantProfileModule,
  storeRolesModule,
  storeExportModule,
  productInsightsModule,
  productNumbersModule,
  digitalProductsModule,
  platformMailModule,
  phoneCodesModule,
  customerSignInModule,
  messageCreditModule,
  platformMonitoringModule,
];

export const PLATFORM_MODULES: readonly PlatformModule[] = [...CORE_MODULES, ...EXTENSION_MODULES];

export function registerModuleRoutes(
  app: Express,
  modules: readonly PlatformModule[] = PLATFORM_MODULES
): void {
  const seen = new Set<string>();
  for (const module of modules) {
    if (seen.has(module.id)) throw new Error(`module registered twice: ${module.id}`);
    seen.add(module.id);
    module.register(app);
  }
}

const subscribedBuses = new WeakSet<DomainEventBus>();
/**
 * Subscribes every module to the bus ONCE per process. `createApp()` runs many
 * times in the test suites; subscribing on each call would deliver every event
 * to every handler N times.
 */
export function installModuleSubscriptions(
  bus: DomainEventBus = domainEvents,
  modules: readonly PlatformModule[] = PLATFORM_MODULES
): void {
  if (subscribedBuses.has(bus)) return;
  subscribedBuses.add(bus);
  for (const module of modules) module.subscribe?.(bus);
}
