/**
 * G-20 — every screen behind the owner's menu and the platform team's; owner-screens.ts and
 * platform-staff-screens.ts say which path opens which. Each one's code is asked for when it is
 * first opened.
 */
import { lazyScreen } from "@/lib/lazy-page";

export const AuditTimeline = lazyScreen(
  () => import("@/components/PlatformTeamManager"),
  "AuditTimeline"
);
export const FinanceCenter = lazyScreen(
  () => import("@/components/FinanceCenter"),
  "FinanceCenter"
);
export const PlansManager = lazyScreen(() => import("@/components/PlansManager"), "PlansManager");
export const PlansScreen = lazyScreen(() => import("@/components/PlansScreen"), "PlansScreen");
export const PlatformBrandsPanel = lazyScreen(
  () => import("@/components/brands/PlatformBrandsPanel"),
  "PlatformBrandsPanel"
);
export const PlatformContactCard = lazyScreen(
  () => import("@/components/OwnerAccountPanels"),
  "PlatformContactCard"
);
export const PlatformCustomersPanel = lazyScreen(
  () => import("@/components/platform-customers/PlatformCustomersPanel"),
  "PlatformCustomersPanel"
);
export const PlatformIdentityPanel = lazyScreen(
  () => import("@/components/identity/PlatformIdentityPanel"),
  "PlatformIdentityPanel"
);
export const PlatformLegalPanel = lazyScreen(
  () => import("@/components/PlatformLegalPanel"),
  "PlatformLegalPanel"
);
export const PlatformLogoSection = lazyScreen(
  () => import("@/components/PlatformLogoSection"),
  "PlatformLogoSection"
);
export const PlatformMarketCampaignsPanel = lazyScreen(
  () => import("@/components/PlatformMarketCampaignsPanel"),
  "PlatformMarketCampaignsPanel"
);
export const PlatformMarketContentPanel = lazyScreen(
  () => import("@/components/PlatformMarketContentPanel"),
  "PlatformMarketContentPanel"
);
export const PlatformMarketCouponsPanel = lazyScreen(
  () => import("@/components/PlatformMarketCouponsPanel"),
  "PlatformMarketCouponsPanel"
);
export const PlatformMarketImageIndexPanel = lazyScreen(
  () => import("@/components/PlatformMarketImageIndexPanel"),
  "PlatformMarketImageIndexPanel"
);
export const PlatformMarketPanel = lazyScreen(
  () => import("@/components/PlatformMarketPanel"),
  "PlatformMarketPanel"
);
export const PlatformMarketPaymentsPanel = lazyScreen(
  () => import("@/components/PlatformMarketPaymentsPanel"),
  "PlatformMarketPaymentsPanel"
);
export const PlatformMarketReelsPanel = lazyScreen(
  () => import("@/components/PlatformMarketReelsPanel"),
  "PlatformMarketReelsPanel"
);
export const PlatformMarketSupportPanel = lazyScreen(
  () => import("@/components/PlatformMarketSupportPanel"),
  "PlatformMarketSupportPanel"
);
export const PlatformMarketWheelPanel = lazyScreen(
  () => import("@/components/PlatformMarketWheelPanel"),
  "PlatformMarketWheelPanel"
);
export const PlatformMessagesPanel = lazyScreen(
  () => import("@/components/platform-messages/PlatformMessagesPanel"),
  "PlatformMessagesPanel"
);
export const PlatformModulesPanel = lazyScreen(
  () => import("@/components/PlatformModulesPanel"),
  "PlatformModulesPanel"
);
export const PlatformPulse = lazyScreen(
  () => import("@/components/PlatformPulse"),
  "PlatformPulse"
);
export const PlatformServicesPanel = lazyScreen(
  () => import("@/components/PlatformServicesPanel"),
  "PlatformServicesPanel"
);
export const PlatformStoresDirectory = lazyScreen(
  () => import("@/components/PlatformStoresDirectory"),
  "PlatformStoresDirectory"
);
export const PlatformTeamManager = lazyScreen(
  () => import("@/components/PlatformTeamManager"),
  "PlatformTeamManager"
);
export const PlatformTeamMessages = lazyScreen(
  () => import("@/components/TeamMessages"),
  "PlatformTeamMessages"
);
export const RegistrationCenter = lazyScreen(
  () => import("@/components/RegistrationCenter"),
  "RegistrationCenter"
);
export const SubscriptionsManager = lazyScreen(
  () => import("@/components/SubscriptionsManager"),
  "SubscriptionsManager"
);
export const TestimonialsPanel = lazyScreen(
  () => import("@/components/platform-landing/TestimonialsPanel"),
  "TestimonialsPanel"
);
export const UpgradeRequestsPanel = lazyScreen(
  () => import("@/components/UpgradeRequestsPanel"),
  "UpgradeRequestsPanel"
);
export const VitalsPanel = lazyScreen(
  () => import("@/components/platform-vitals/VitalsPanel"),
  "VitalsPanel"
);
