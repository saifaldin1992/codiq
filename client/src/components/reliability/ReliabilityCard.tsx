/**
 * ق-365 — a phone's record across the platform: the percentage and its colour, then the counts.
 * Fewer than three delivered-or-refused orders is «زبون جديد», never 0% or 100%.
 */
import { ShieldCheck } from "lucide-react";
import { t } from "@/i18n";
import { numberFormat } from "@/lib/locale";
import type { ReliabilityRecord } from "@/lib/customer-reliability";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

const TONE = {
  trusted: "bg-codiq-success-soft text-codiq-success",
  caution: "bg-codiq-warning-soft text-codiq-warning",
  risky: "bg-codiq-danger-soft text-codiq-danger-on-soft",
};

export function ReliabilityCard({
  record,
  minRated = 3,
}: {
  record: ReliabilityRecord;
  minRated?: number;
}) {
  const n = (value: number) => numberFormat.format(value);
  const counts: [string, number][] = [
    [t("reliability.orders"), record.orders],
    [t("reliability.delivered"), record.delivered],
    [t("reliability.refused"), record.refused],
    [t("reliability.returnedAfter"), record.returnedAfter],
  ];
  return (
    <Card
      look="sm line"
      data-testid="reliability-card"
      data-level={record.level ?? "new"}
      className="space-y-3"
    >
      <p className="flex items-center gap-2 text-xs font-bold text-codiq-text-secondary">
        <ShieldCheck className="h-4 w-4 text-codiq-accent" aria-hidden />
        {t("reliability.cardTitle")}
      </p>
      {record.rated && record.level && record.receivedPercent !== null ? (
        <div className="flex flex-wrap items-center gap-3">
          <span
            data-testid="reliability-percent"
            className="font-display text-3xl font-extrabold text-codiq-text"
          >
            {t("reliability.percent", { percent: n(record.receivedPercent) })}
          </span>
          <span className="text-xs text-codiq-text-muted">{t("reliability.percentLabel")}</span>
          <Badge className={TONE[record.level]}>{t(`reliability.level.${record.level}`)}</Badge>
        </div>
      ) : (
        <div>
          <p data-testid="reliability-new" className="text-sm font-bold text-codiq-text">
            {t("reliability.new")}
          </p>
          <p className="text-xs text-codiq-text-muted">
            {t("reliability.newHint", { min: n(minRated) })}
          </p>
        </div>
      )}
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {counts.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-codiq-surface-sunken px-3 py-2">
            <dt className="text-[11px] text-codiq-text-muted">{label}</dt>
            <dd className="text-sm font-bold text-codiq-text">{n(value)}</dd>
          </div>
        ))}
      </dl>
      <p className="text-[11px] leading-5 text-codiq-text-muted">{t("reliability.footnote")}</p>
    </Card>
  );
}
