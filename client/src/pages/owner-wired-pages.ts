/**
 * The owner-dashboard pages that render a real screen (the rest show their placeholder).
 * Moved out of OwnerDashboard.tsx, which is over the size limit; the home page is wired too.
 */
export const OWNER_WIRED_PAGES: ReadonlySet<string> = new Set([
  "/platform/dashboard/account/security",
  "/platform/dashboard/account/contact",
  "/platform/dashboard/account/sessions-devices",
  "/platform/dashboard/merchants",
  "/platform/dashboard/stores",
  "/platform/dashboard/platform-settings",
  "/platform/dashboard/upgrade-requests",
  "/platform/dashboard/platform-staff",
  "/platform/dashboard/team-messages",
  "/platform/dashboard/services",
  "/platform/dashboard/modules",
  "/platform/dashboard/market",
  "/platform/dashboard/identity",
  "/platform/dashboard/brands",
  "/platform/dashboard/testimonials",
  "/platform/dashboard/vitals",
  "/platform/dashboard/customers",
  "/platform/dashboard/market-content",
  "/platform/dashboard/market-support",
  "/platform/dashboard/messages",
  "/platform/dashboard/market-campaigns",
  "/platform/dashboard/market-coupons",
  "/platform/dashboard/market-wheel",
  "/platform/dashboard/market-reels",
  "/platform/dashboard/market-image-index",
  "/platform/dashboard/market-payments",
  "/platform/dashboard/legal",
]);
