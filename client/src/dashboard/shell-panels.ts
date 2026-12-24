/**
 * G-20 — the screens a dashboard's shell opens itself, not through its table of screens. Each one's
 * code is asked for when it is first opened.
 */
import { lazyScreen } from "@/lib/lazy-page";

export const AccountSecurityPanel = lazyScreen(
  () => import("@/components/AccountSecurityPanel"),
  "AccountSecurityPanel"
);
export const AllSections = lazyScreen(
  () => import("@/components/dashboard-shell/all-sections"),
  "AllSections"
);
export const ManualMerchantForm = lazyScreen(
  () => import("@/components/ManualMerchantForm"),
  "ManualMerchantForm"
);
export const MerchantsDirectory = lazyScreen(
  () => import("@/components/MerchantsDirectory"),
  "MerchantsDirectory"
);
export const OrderWorkspace = lazyScreen(
  () => import("@/components/OrderWorkspace"),
  "OrderWorkspace"
);
export const OwnerEmailCard = lazyScreen(
  () => import("@/components/OwnerEmailCard"),
  "OwnerEmailCard"
);
export const OwnerTotpCard = lazyScreen(
  () => import("@/components/OwnerAccountPanels"),
  "OwnerTotpCard"
);
export const PlatformMessagesPanel = lazyScreen(
  () => import("@/components/platform-messages/PlatformMessagesPanel"),
  "PlatformMessagesPanel"
);
export const PlatformServicesPanel = lazyScreen(
  () => import("@/components/PlatformServicesPanel"),
  "PlatformServicesPanel"
);
export const PlatformSettingsPanel = lazyScreen(
  () => import("@/components/PlatformSettingsPanel"),
  "PlatformSettingsPanel"
);
export const StaffSecurityScreen = lazyScreen(
  () => import("@/components/StaffSecurityScreen"),
  "StaffSecurityScreen"
);
