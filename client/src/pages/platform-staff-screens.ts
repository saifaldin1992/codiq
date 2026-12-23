import type { ComponentType } from "react";
import type { PlatformPermissionCode } from "@/config/platform-permission-labels";
import {
  AuditTimeline,
  FinanceCenter,
  PlansManager,
  PlatformLogoSection,
  PlatformPulse,
  PlatformStoresDirectory,
  PlatformTeamMessages,
  RegistrationCenter,
  SubscriptionsManager,
  UpgradeRequestsPanel,
} from "@/dashboard/platform-panels";

/**
 * The platform-staff shell's screens that take nothing from it, by section, each with the
 * permission that opens it (null: every member). Presentation only — the server decides.
 */
export const PLATFORM_STAFF_SCREENS: Record<
  string,
  { permission: PlatformPermissionCode | null; Screen: ComponentType }
> = {
  registrations: { permission: "registrations.approve", Screen: RegistrationCenter },
  stores: { permission: "merchants.manage", Screen: PlatformStoresDirectory },
  plans: { permission: "plans.manage", Screen: PlansManager },
  subscriptions: { permission: "plans.manage", Screen: SubscriptionsManager },
  "upgrade-requests": { permission: "plans.manage", Screen: UpgradeRequestsPanel },
  finance: { permission: "finance.view", Screen: FinanceCenter },
  overview: { permission: "overview.view", Screen: PlatformPulse },
  brand: { permission: "brand.manage", Screen: PlatformLogoSection },
  "team-messages": { permission: null, Screen: PlatformTeamMessages },
  audit: { permission: "audit.view", Screen: AuditTimeline },
};
