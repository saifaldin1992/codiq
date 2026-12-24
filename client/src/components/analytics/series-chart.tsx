/**
 * What came in by day, week or month: bars for the money, a line for the number of orders
 * (decision §8.13: hand-drawn SVG, no chart library). ق-494: the names under the bars are as many
 * as there is room for, the newest always among them; every bar still says its own on a touch.
 */
import { t } from "@/i18n";
import { iqd, LOCALE, num } from "@/lib/locale";
import type { Interval, SeriesBucket } from "./types";

const WIDTH = 720;
const HEIGHT = 240;
const PAD_X = 14;
const PAD_TOP = 18;
const CHART = HEIGHT - PAD_TOP - 34;
const FLOOR = PAD_TOP + CHART;
/** The most names that stand side by side without touching. */
const NAMES = 10;

function bucketName(iso: string, interval: Interval): string {
  const date = new Date(iso);
  if (interval === "month")
    return date.toLocaleDateString(LOCALE, { month: "short", year: "2-digit" });
  return date.toLocaleDateString(LOCALE, { day: "numeric", month: "numeric" });
}

export function SeriesChart({ series, interval }: { series: SeriesBucket[]; interval: Interval }) {
  if (!series.length)
    return (
      <p className="rounded-2xl bg-codiq-surface-sunken px-4 py-6 text-center text-sm text-codiq-text-muted">
        {t("analytics.chart.none")}
      </p>
    );
  const maxOrders = Math.max(...series.map((bucket) => bucket.ordersCount), 1);
  const slot = (WIDTH - PAD_X * 2) / series.length;
  const x = (index: number) => PAD_X + slot * index + slot / 2;
  const ordersAt = (bucket: SeriesBucket) => FLOOR - (bucket.ordersCount / maxOrders) * CHART;
  const line = series.map((bucket, index) => `${x(index)},${ordersAt(bucket)}`).join(" ");
  return (
    <div className="overflow-x-auto">
      <svg
        direction="ltr"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={t("analytics.chart.name")}
        className="min-w-[520px] w-full"
      >
        {[0.25, 0.5, 0.75, 1].map((part) => (
          <line
            key={part}
            x1={PAD_X}
            x2={WIDTH - PAD_X}
            y1={FLOOR - CHART * part}
            y2={FLOOR - CHART * part}
            stroke="var(--codiq-border)"
            strokeWidth={1}
          />
        ))}
        <Bars {...{ series, interval, slot, x }} />
        <polyline
          points={line}
          fill="none"
          stroke="var(--codiq-highlight)"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {series.map((bucket, index) => (
          <circle
            key={bucket.bucketStart}
            cx={x(index)}
            cy={ordersAt(bucket)}
            r={Math.min(3.5, slot / 3)}
            fill="var(--codiq-highlight)"
          >
            <title>{t("analytics.chart.orders", { count: num(bucket.ordersCount) })}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

type BarsProps = {
  series: SeriesBucket[];
  interval: Interval;
  slot: number;
  x: (index: number) => number;
};

function Bars({ series, interval, slot, x }: BarsProps) {
  const maxTotal = Math.max(...series.map((bucket) => bucket.totalIqd), 1);
  const width = Math.min(slot * 0.55, 46);
  const every = Math.ceil(series.length / NAMES);
  return (
    <>
      {series.map((bucket, index) => {
        const height = (bucket.totalIqd / maxTotal) * CHART;
        const name = bucketName(bucket.bucketStart, interval);
        const said = { at: name, total: iqd(bucket.totalIqd), count: num(bucket.ordersCount) };
        return (
          <g key={bucket.bucketStart} fill="var(--codiq-text-muted)">
            <rect
              x={x(index) - width / 2}
              y={FLOOR - height}
              width={width}
              height={Math.max(height, bucket.totalIqd > 0 ? 3 : 0)}
              rx={Math.min(5, width / 2)}
              fill="var(--codiq-accent)"
              opacity={0.85}
            >
              <title>{t("analytics.chart.bar", said)}</title>
            </rect>
            {(series.length - 1 - index) % every === 0 ? (
              <text x={x(index)} y={HEIGHT - 12} textAnchor="middle" fontSize={11}>
                {name}
              </text>
            ) : null}
          </g>
        );
      })}
    </>
  );
}
