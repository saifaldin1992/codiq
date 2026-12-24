/** The merchant sidebar's «المالية»: his numbers, his cash, his account with Codiq, his plan. */
import { sectionIcon } from "@/components/ui/section-icon";
import { t } from "@/i18n";
import type { NavGroup } from "./navigation";

export const merchantFinanceGroup: NavGroup = {
  id: "finance",
  label: t("shell.finance"),
  icon: sectionIcon("wallet"),
  entries: [
    // ONE reports home. There were two «التقارير» in two different groups, and
    // a merchant had to guess which of them held his numbers.
    {
      label: t("shell.reports"),
      path: "/merchant/dashboard/orders/reports",
      status: "implemented",
      capability: "data.analytics",
    },
    // ق-246, ق-408: what each courier company holds of his cash — handovers, the manifest and the
    // reconciliation. 25أ replaces the data source, not the screen.
    {
      label: t("shell.deliveryCash"),
      path: "/merchant/dashboard/orders/delivery",
      status: "implemented",
      capability: "delivery.handover",
    },
    {
      label: t("shell.settlements"),
      path: "/merchant/dashboard/orders/settlements",
      status: "implemented",
    },
    {
      label: t("shell.monthly"),
      path: "/merchant/dashboard/marketing/monthly",
      status: "implemented",
      capability: "data.monthly_report",
    },
    {
      label: t("shell.subscription"),
      path: "/merchant/dashboard/settings/subscription",
      status: "implemented",
    },
  ],
};
