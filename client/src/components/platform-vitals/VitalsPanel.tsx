/**
 * ق-327 — «سرعة الصفحات»: the 75th percentile of each speed metric, per kind of page and class
 * of device, from real visitors over the days the owner picks — judged by Google's own lines.
 */
import "@/i18n/for-vitals"; // first: its words
import { useEffect, useState } from "react";
import { Gauge } from "lucide-react";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { dashboardApi } from "@/lib/dashboard-api";
import { numberFormat } from "@/lib/locale";
import { SelectField } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

type Rating = "good" | "needs-improvement" | "poor";
type VitalRow = {
  surface: string;
  device: string;
  metric: string;
  samples: number;
  p75: number;
  rating: Rating;
};
const DAY_CHOICES = [1, 7, 28, 90] as const;
const RATING_STYLE: Record<Rating, string> = {
  good: "bg-codiq-success-soft text-codiq-success",
  "needs-improvement": "bg-codiq-warning-soft text-codiq-warning",
  poor: "bg-codiq-danger-soft text-codiq-danger",
};
const label = (key: string) => t(key as MessageKey);
const shown = (row: VitalRow) =>
  row.metric === "CLS"
    ? numberFormat.format(row.p75)
    : t("vitals.ms", { value: numberFormat.format(row.p75) });

function useVitals(days: number) {
  const [rows, setRows] = useState<VitalRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setFailed(false);
    dashboardApi<{ rows: VitalRow[] }>(`/api/platform/vitals?days=${days}`)
      .then((answer) => live && setRows(answer.rows))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [days]);
  return { rows, failed };
}

function VitalsTable({ rows }: { rows: VitalRow[] }) {
  const heads = ["surface", "device", "metric", "p75", "samples", "rating"] as const;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-start text-sm" data-testid="vitals-table">
        <thead className="text-xs text-codiq-text-muted">
          <tr>
            {heads.map((head) => (
              <th key={head} className="px-2 py-2 text-start font-bold">
                {t(`vitals.${head}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={`${row.surface}-${row.device}-${row.metric}`}
              className="border-t border-codiq-border text-codiq-text"
              data-testid="vitals-row"
            >
              <td className="px-2 py-2">{label(`vitals.surface.${row.surface}`)}</td>
              <td className="px-2 py-2">{label(`vitals.device.${row.device}`)}</td>
              <td className="px-2 py-2">{label(`vitals.metric.${row.metric}`)}</td>
              <td className="px-2 py-2 font-bold">{shown(row)}</td>
              <td className="px-2 py-2">{numberFormat.format(row.samples)}</td>
              <td className="px-2 py-2">
                <Badge size="sm" className={RATING_STYLE[row.rating]}>
                  {label(`vitals.rating.${row.rating}`)}
                </Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function VitalsPanel() {
  const [days, setDays] = useState<number>(7);
  const { rows, failed } = useVitals(days);
  return (
    <Card as="section" look="lg line" data-testid="platform-vitals" className="space-y-4">
      <header className="flex items-start gap-3">
        <Gauge className="mt-1 h-5 w-5 text-codiq-accent" />
        <div className="flex-1">
          <h2 className="text-lg font-bold text-codiq-text">{t("vitals.title")}</h2>
          <p className="text-sm text-codiq-text-secondary">{t("vitals.intro")}</p>
        </div>
        <SelectField
          className="w-auto"
          aria-label={t("vitals.days")}
          data-testid="vitals-days"
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
          fieldSize="sm"
        >
          {DAY_CHOICES.map((choice) => (
            <option key={choice} value={choice}>
              {t("vitals.daysOption", { days: numberFormat.format(choice) })}
            </option>
          ))}
        </SelectField>
      </header>
      {failed ? (
        <p role="alert" className="text-sm font-bold text-codiq-danger">
          {t("vitals.failed")}
        </p>
      ) : rows && rows.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">{t("vitals.empty")}</p>
      ) : rows ? (
        <VitalsTable rows={rows} />
      ) : null}
    </Card>
  );
}
