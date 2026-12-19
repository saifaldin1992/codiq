/** Split from navigation.ts, which re-exports it. */
import { t } from "@/i18n";
import type { NavEntry } from "./navigation";

/**
 * Everything scheduled but not built, for the merchant.
 *
 * OUT of the sidebar and INTO one page. These are the same entries that used to
 * sit inline wearing a «قريباً» badge. Keeping them here preserves the honest
 * roadmap while giving fifteen dead ends back to the person trying to run his
 * shop. The dashboards still index these paths, so a bookmark to one keeps
 * showing its correct «قادمة ضمن المرحلة X» screen rather than falling through
 * to a generic page.
 */
export const merchantRoadmap: NavEntry[] = [
  // ق-246: the manual precursor of 25أ — handovers, the courier manifest and
  // the COD cash reconciliation. 25أ replaces the data source, not the screen.
  {
    label: "التسليم",
    path: "/merchant/dashboard/orders/delivery",
    status: "implemented",
    capability: "delivery.handover",
  },
  { label: "العروض", path: "/merchant/dashboard/marketing/offers", status: { phase: "25ب" } },
  { label: "الحملات", path: "/merchant/dashboard/marketing/campaigns", status: { phase: "25ب" } },
  {
    label: "التواصل",
    path: "/merchant/dashboard/marketing/communication",
    status: { phase: "25ب" },
  },
  { label: "القالب", path: "/merchant/dashboard/storefront/theme", status: { phase: "21" } },
  { label: "الصفحات", path: "/merchant/dashboard/storefront/pages", status: { phase: "21" } },
  {
    label: "محرر الصفحات",
    path: "/merchant/dashboard/storefront/page-editor",
    status: { phase: "21" },
  },
  {
    label: "القوائم والتنقل",
    path: "/merchant/dashboard/storefront/navigation",
    status: { phase: "21" },
  },
  { label: "الوسائط", path: "/merchant/dashboard/storefront/media", status: { phase: "21+" } },
  { label: "SEO", path: "/merchant/dashboard/storefront/seo", status: { phase: "22" } },
  {
    label: "النشر والإصدارات",
    path: "/merchant/dashboard/storefront/publishing-versions",
    status: { phase: "21+" },
  },
  { label: "الملف الشخصي", path: "/merchant/dashboard/account/profile", status: { phase: "19" } },
  { label: "اللغة", path: "/merchant/dashboard/account/language", status: { phase: "22" } },
];

/** The one sidebar entry that leads to everything above. */
export const merchantRoadmapEntry: NavEntry = {
  label: t("shell.roadmap"),
  path: "/merchant/dashboard/roadmap",
  status: "implemented",
};
