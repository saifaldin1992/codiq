/** ق-504 — what the merchant has used of each of his plan's limits, the month's orders first. */
import { t } from "@/i18n";
import { num } from "@/lib/locale";
import { cn } from "@/lib/utils";
import { limitLevel, usedPercent } from "@shared/plans/order-limit";
import { isUnlimited } from "@shared/plans/limits";
import { storageText } from "./plan-words";

export type Entitlement = { feature: string; label: string; limit: number; used: number };

const ORDERS = "max_monthly_orders";
const BARS = [
  ORDERS,
  "max_monthly_sales",
  "max_products",
  "max_categories",
  "max_staff",
  "max_stores",
  "max_image_storage_mb",
];
const LOOK = {
  near: { bar: "bg-codiq-warning", words: "text-codiq-warning" },
  reached: { bar: "bg-codiq-danger", words: "text-codiq-danger" },
  fine: { bar: "bg-codiq-accent-fill", words: "text-codiq-text" },
};

function UsageBar({ row }: { row: Entitlement }) {
  const isStorage = row.feature === "max_image_storage_mb";
  const said = isStorage ? storageText : num;
  const name = row.feature === ORDERS ? t("plans.mine.orders") : row.label;
  // A limit of one that is used, one store of one, is how it should be: only a count that keeps
  // growing is coloured.
  const look = LOOK[(row.limit > 1 && limitLevel(row.used, row.limit)) || "fine"];
  return (
    <div data-testid={`entitlement-${row.feature}`} className="space-y-1.5">
      <p className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold text-codiq-text">
          {isStorage ? t("plans.mine.images") : name}
        </span>
        <span className={cn("font-bold", look.words)}>
          {isUnlimited(row.limit)
            ? t("plans.mine.ofNone", { used: said(row.used) })
            : t("plans.mine.of", { used: said(row.used), limit: said(row.limit) })}
        </span>
      </p>
      <div className="h-2.5 overflow-hidden rounded-full bg-codiq-neutral-soft">
        <div
          className={cn("h-full rounded-full", look.bar)}
          style={{ width: `${usedPercent(row.used, row.limit)}%` }}
        />
      </div>
    </div>
  );
}

export function UsageBars({ rows }: { rows: Entitlement[] }) {
  const inOrder = BARS.flatMap((feature) => rows.filter((row) => row.feature === feature));
  return (
    <div className="space-y-4">
      {inOrder.map((row) => (
        <UsageBar key={row.feature} row={row} />
      ))}
      <p data-testid="entitlement-orders-rule" className="text-xs leading-6 text-codiq-text-muted">
        {t("plans.mine.rule")}
      </p>
    </div>
  );
}
