/**
 * G-20 — every screen behind the owner's menu and the platform team's; owner-screens.ts and
 * platform-staff-screens.ts say which path opens which. Each one's code is asked for when it is
 * first opened.
 */
import { lazyScreen } from "@/lib/lazy-page";

export const AuditTimeline = lazyScreen(
  () => import("@/components/platform-audit/AuditTimeline"),
  "AuditTimeline"
);
export const FinanceCenter = lazyScreen(
  () => import("@/components/FinanceCenter"),
  "FinanceCenter"
);
export const OwnerAssistant = lazyScreen(
  () => import("@/components/platform-messages/PlatformMessagesPanel"),
  "OwnerAssistant"
);
export const OwnerAvailability = lazyScreen(
  () => import("@/components/PlatformServicesPanel"),
  "OwnerAvailability"
);
export const OwnerBroadcasts = lazyScreen(
  () => import("@/components/platform-messages/PlatformMessagesPanel"),
  "OwnerBroadcasts"
);
export const OwnerCredit = lazyScreen(
  () => import("@/components/message-credit/OwnerCredit"),
  "OwnerCredit"
);
export const OwnerDesk = lazyScreen(
  () => import("@/components/platform-messages/PlatformMessagesPanel"),
  "OwnerDesk"
);
export const OwnerEscalations = lazyScreen(
  () => import("@/components/platform-messages/PlatformMessagesPanel"),
  "OwnerEscalations"
);
export const OwnerMaintenance = lazyScreen(
  () => import("@/components/PlatformServicesPanel"),
  "OwnerMaintenance"
);
export const OwnerReports = lazyScreen(
  () => import("@/components/platform-messages/PlatformMessagesPanel"),
  "OwnerReports"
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
export const AgencyDesk = lazyScreen(
  () => import("@/components/platform-agencies/AgencyDesk"),
  "AgencyDesk"
);
export const PlatformIdentityPanel = lazyScreen(
  () => import("@/components/identity/PlatformIdentityPanel"),
  "PlatformIdentityPanel"
);
export const PlatformLegalPanel = lazyScreen(
  () => import("@/components/PlatformLegalPanel"),
  "PlatformLegalPanel"
);
export const PlatformLookPanel = lazyScreen(
  () => import("@/components/platform-look/PlatformLookPanel"),
  "PlatformLookPanel"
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
export const PlatformModulesPanel = lazyScreen(
  () => import("@/components/PlatformModulesPanel"),
  "PlatformModulesPanel"
);
export const PlatformPulse = lazyScreen(
  () => import("@/components/PlatformPulse"),
  "PlatformPulse"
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
export const RoadmapPanel = lazyScreen(() => import("@/components/RoadmapPanel"), "RoadmapPanel");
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
export const HomeLight = lazyScreen(
  () => import("@/components/platform-monitoring/HomeLight"),
  "HomeLight"
);
export const StatusPanel = lazyScreen(
  () => import("@/components/platform-monitoring/StatusPanel"),
  "StatusPanel"
);
export const SignInsPanel = lazyScreen(
  () => import("@/components/platform-monitoring/SignInsPanel"),
  "SignInsPanel"
);
export const AlertsPanel = lazyScreen(
  () => import("@/components/platform-monitoring/AlertsPanel"),
  "AlertsPanel"
);
