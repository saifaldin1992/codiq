import type { ComponentType } from "react";
import { PlatformContactCard } from "@/components/OwnerAccountPanels";
import { PlatformTeamMessages } from "@/components/TeamMessages";
import { FinanceCenter } from "@/components/FinanceCenter";
import { PlansScreen } from "@/components/PlansScreen";
import { PlatformLegalPanel } from "@/components/PlatformLegalPanel";
import { PlatformMarketCampaignsPanel } from "@/components/PlatformMarketCampaignsPanel";
import { PlatformMarketContentPanel } from "@/components/PlatformMarketContentPanel";
import { PlatformMarketCouponsPanel } from "@/components/PlatformMarketCouponsPanel";
import { PlatformMarketImageIndexPanel } from "@/components/PlatformMarketImageIndexPanel";
import { PlatformMarketPanel } from "@/components/PlatformMarketPanel";
import { PlatformIdentityPanel } from "@/components/identity/PlatformIdentityPanel";
import { PlatformBrandsPanel } from "@/components/brands/PlatformBrandsPanel";
import { PlatformMarketPaymentsPanel } from "@/components/PlatformMarketPaymentsPanel";
import { PlatformMarketReelsPanel } from "@/components/PlatformMarketReelsPanel";
import { PlatformMarketSupportPanel } from "@/components/PlatformMarketSupportPanel";
import { PlatformMarketWheelPanel } from "@/components/PlatformMarketWheelPanel";
import { PlatformMessagesPanel } from "@/components/platform-messages/PlatformMessagesPanel";
import { PlatformModulesPanel } from "@/components/PlatformModulesPanel";
import { PlatformServicesPanel } from "@/components/PlatformServicesPanel";
import { PlatformStoresDirectory } from "@/components/PlatformStoresDirectory";
import { PlatformTeamManager } from "@/components/PlatformTeamManager";
import { RegistrationCenter } from "@/components/RegistrationCenter";
import { SubscriptionsManager } from "@/components/SubscriptionsManager";
import { UpgradeRequestsPanel } from "@/components/UpgradeRequestsPanel";
import { TestimonialsPanel } from "@/components/platform-landing/TestimonialsPanel";
import { VitalsPanel } from "@/components/platform-vitals/VitalsPanel";
import { PlatformCustomersPanel } from "@/components/platform-customers/PlatformCustomersPanel";

/**
 * The owner's screens that take nothing from the shell, by their path — one line each instead of
 * one branch each in OwnerDashboard's chain. A screen that needs `navigate` or a mode stays there.
 */
export const OWNER_SCREENS: Record<string, ComponentType> = {
  "/platform/dashboard/stores": PlatformStoresDirectory,
  "/platform/dashboard/services": PlatformServicesPanel,
  "/platform/dashboard/modules": PlatformModulesPanel,
  "/platform/dashboard/market": PlatformMarketPanel,
  "/platform/dashboard/identity": PlatformIdentityPanel,
  "/platform/dashboard/brands": PlatformBrandsPanel,
  "/platform/dashboard/market-content": PlatformMarketContentPanel,
  "/platform/dashboard/legal": PlatformLegalPanel,
  "/platform/dashboard/testimonials": TestimonialsPanel,
  "/platform/dashboard/vitals": VitalsPanel,
  "/platform/dashboard/customers": PlatformCustomersPanel,
  "/platform/dashboard/market-support": PlatformMarketSupportPanel,
  "/platform/dashboard/messages": PlatformMessagesPanel,
  "/platform/dashboard/market-campaigns": PlatformMarketCampaignsPanel,
  "/platform/dashboard/market-coupons": PlatformMarketCouponsPanel,
  "/platform/dashboard/market-wheel": PlatformMarketWheelPanel,
  "/platform/dashboard/market-reels": PlatformMarketReelsPanel,
  "/platform/dashboard/market-image-index": PlatformMarketImageIndexPanel,
  "/platform/dashboard/market-payments": PlatformMarketPaymentsPanel,
  "/platform/dashboard/platform-staff": PlatformTeamManager,
  "/platform/dashboard/team-messages": PlatformTeamMessages,
  "/platform/dashboard/plans": PlansScreen,
  "/platform/dashboard/subscriptions": SubscriptionsManager,
  "/platform/dashboard/upgrade-requests": UpgradeRequestsPanel,
  "/platform/dashboard/account/contact": PlatformContactCard,
  "/platform/dashboard/merchants/registration-requests": RegistrationCenter,
  "/platform/dashboard/commissions": FinanceCenter,
  "/platform/dashboard/settlements": FinanceCenter,
  "/platform/dashboard/financial-reports": FinanceCenter,
};
