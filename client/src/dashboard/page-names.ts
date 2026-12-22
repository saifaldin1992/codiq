/**
 * ق-380 — the name of a dashboard page the menu does not list. An order's own page, a status link
 * and an unknown address all used to be headed «صفحة تجريبية» (a trial page), for the merchant
 * and for the owner alike.
 */
import type { NavEntryStatus } from "@/config/navigation";
import { t } from "@/i18n";

export type DashboardPage = { label: string; group: string; status: NavEntryStatus };
type OrderPage = { kind: "detail" } | { kind: "list"; title: string } | null;

/** Two older addresses that open a settings screen: they carry that screen's name. */
const SAME_SCREEN: Readonly<Record<string, string>> = {
  "/merchant/dashboard/stores/manage": "/merchant/dashboard/settings/store",
  "/merchant/dashboard/account/notifications": "/merchant/dashboard/settings/notifications",
};

/** The menu's own name for `path`, else the order page's; `missing` when no page is there. */
export function dashboardPage(
  menu: ReadonlyMap<string, DashboardPage>,
  path: string,
  orders: OrderPage,
  shell: string
): DashboardPage & { missing: boolean } {
  const listed = menu.get(SAME_SCREEN[path] ?? path);
  if (listed) return { ...listed, missing: false };
  const page = { status: "implemented" as const, missing: orders === null };
  if (!orders) return { ...page, label: t("notFound.title"), group: shell };
  const label = orders.kind === "detail" ? t("orders.detailPage") : orders.title;
  return { ...page, label, group: t("orders.group") };
}
