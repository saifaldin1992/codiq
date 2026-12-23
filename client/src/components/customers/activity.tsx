/**
 * ت-2 — the activity segments the owner approved: active = a purchase within
 * 90 days, at risk = the last one 90–180 days ago, inactive = over 180 days.
 * The server labels each row; this file only names and colours the labels.
 */
import { t } from "@/i18n";

export type Segment = "" | "new" | "active" | "at_risk" | "inactive" | "prospect";
export type Activity = "active" | "at_risk" | "inactive" | "prospect";

/** The directory's filter chips, «الكل» first. */
export const SEGMENT_CHIPS: { value: Segment; label: () => string }[] = [
  { value: "", label: () => t("customers.segment.all") },
  { value: "new", label: () => t("customers.segment.new") },
  { value: "active", label: () => t("customers.segment.active") },
  { value: "at_risk", label: () => t("customers.segment.at_risk") },
  { value: "inactive", label: () => t("customers.segment.inactive") },
  { value: "prospect", label: () => t("customers.segment.prospect") },
];

const TONE: Record<Activity, string> = {
  active: "bg-codiq-success-soft text-codiq-success",
  at_risk: "bg-codiq-warning-soft text-codiq-warning",
  inactive: "bg-codiq-danger-soft text-codiq-danger",
  prospect: "bg-codiq-neutral-soft text-codiq-text-muted",
};

/** One row's activity label; nothing for a server that does not send one yet. */
export function ActivityBadge({ activity }: { activity?: Activity }) {
  if (!activity) return null;
  return (
    <span
      data-testid="customer-activity"
      data-activity={activity}
      className={`rounded-full px-2.5 py-1 ${TONE[activity]}`}
    >
      {t(`customers.activity.${activity}`)}
    </span>
  );
}

/** The analytics customers summary (analytics.service.ts `customersSummary`). */
export type CustomersSummary = {
  totalCustomers: number;
  newCustomers: number;
  activeCustomers: number;
  atRiskCustomers?: number;
  inactiveCustomers?: number;
  prospectCustomers: number;
};

/** The report's customer tiles, in the directory's segment order. */
export function summaryTiles(summary: CustomersSummary) {
  return [
    { label: t("customers.summary.total"), value: summary.totalCustomers },
    { label: t("customers.summary.new"), value: summary.newCustomers },
    { label: t("customers.summary.active"), value: summary.activeCustomers },
    { label: t("customers.segment.at_risk"), value: summary.atRiskCustomers ?? 0 },
    { label: t("customers.segment.inactive"), value: summary.inactiveCustomers ?? 0 },
    { label: t("customers.segment.prospect"), value: summary.prospectCustomers },
  ];
}
