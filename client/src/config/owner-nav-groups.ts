/**
 * The owner's «الطلبات» and «الزبائن» groups — split from navigation.ts, which is over the size
 * limit and lists them in their place. و-2 / و-3 (ق-366): the platform's customers, by phone.
 */
import { sectionIcon } from "@/components/ui/section-icon";
import { t } from "@/i18n";
import type { NavGroup } from "./navigation";

export const ownerOrdersGroup: NavGroup = {
  id: "orders",
  label: t("ownerNav.orders"),
  icon: sectionIcon("receipt"),
  entries: [
    // Status sub-menus live as filter chips inside the orders page now (pass A).
    { label: t("ownerNav.allOrders"), path: "/platform/dashboard/orders", status: "implemented" },
    {
      label: t("ownerNav.actionNeeded"),
      path: "/platform/dashboard/orders/action-needed",
      status: "implemented",
    },
    {
      label: t("ownerNav.returns"),
      path: "/platform/dashboard/orders/returns",
      status: "implemented",
    },
    {
      label: t("ownerNav.delivery"),
      path: "/platform/dashboard/orders/delivery",
      status: { phase: t("ownerNav.phase25a") },
    },
    // 20B: MERCHANT analytics; platform-wide order reports come with operations.
    {
      label: t("ownerNav.reports"),
      path: "/platform/dashboard/orders/reports",
      status: { phase: "24" },
    },
  ],
};

export const ownerCustomersGroup: NavGroup = {
  id: "customers",
  label: t("platformCustomers.nav"),
  icon: sectionIcon("users-three"),
  entries: [
    {
      label: t("platformCustomers.navAll"),
      path: "/platform/dashboard/customers",
      status: "implemented",
    },
  ],
};
