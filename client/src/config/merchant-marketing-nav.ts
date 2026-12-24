/** The merchant's marketing group — split from navigation.ts, which lists it in its place. */
import { sectionIcon } from "@/components/ui/section-icon";
import { t } from "@/i18n";
import type { NavGroup } from "./navigation";

export const merchantMarketingGroup: NavGroup = {
  id: "marketing",
  label: t("marketingNav.group"),
  icon: sectionIcon("megaphone"),
  entries: [
    {
      label: t("marketingNav.coupons"),
      path: "/merchant/dashboard/marketing/coupons",
      status: "implemented",
      capability: "offers.coupons",
    },
    // Named for what it actually is. As a second «التقارير» it competed with
    // the real one in المالية for the same word.
    {
      label: t("marketingNav.couponReports"),
      path: "/merchant/dashboard/marketing/reports",
      status: "implemented",
      capability: "data.analytics",
    },
    // ق-322: a short message to the phones of the store's followers, once a week.
    {
      label: t("marketingNav.push"),
      path: "/merchant/dashboard/marketing/push",
      status: "implemented",
    },
  ],
};
