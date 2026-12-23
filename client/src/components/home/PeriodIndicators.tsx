/**
 * Ideas study ج-3 — the home page's indicators for the chosen range, each beside the change
 * from the range of equal length just before it. The server decides what each figure counts
 * (modules/merchant-indicators); this only shows it and the direction it moved.
 */
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { numberFormat as number } from "@/lib/locale";

type Indicators = {
  realisedIqd: number;
  realisedOrders: number;
  upcomingIqd: number;
  upcomingOrders: number;
  averageBasketIqd: number | null;
  deliveryHours: number | null;
  newCustomers: number;
  returningCustomers: number;
  lateOrders?: number;
  dueOrders?: number;
  latePercent?: number | null; // ج-3; an older server sends none
};
type Answer = { indicators: { current: Indicators; previous: Indicators } };
type Key = Exclude<
  keyof Indicators,
  "realisedOrders" | "upcomingOrders" | "lateOrders" | "dueOrders"
>;

/** Which way is better: fewer delivery hours is good news, fewer sales is not. */
const LOWER_IS_BETTER: ReadonlySet<Key> = new Set<Key>(["deliveryHours"]);

/** A rate moves in points, not in percent of itself: 10٪ → 15٪ is «▲ 5 نقاط». */
function PointsChange({ now, before }: { now: number; before: number }) {
  const points = Math.round((now - before) * 10) / 10;
  if (points === 0) return <span className="text-codiq-text-muted">{t("home.kpi.same")}</span>;
  const key = points > 0 ? "home.kpi.pointsUp" : "home.kpi.pointsDown";
  return (
    <span className={points > 0 ? "text-codiq-danger" : "text-codiq-success"}>
      {t(key, { points: number.format(Math.abs(points)) })}
    </span>
  );
}

type ChangeProps = { name: Key; now?: number | null; before?: number | null };

function Change({ name, now = null, before = null }: ChangeProps) {
  if (now === null) return null;
  if (name === "latePercent")
    return before === null ? null : <PointsChange now={now} before={before} />;
  if (before === null || before === 0)
    return now > 0 ? <span className="text-codiq-text-muted">{t("home.kpi.new")}</span> : null;
  const percent = Math.round(((now - before) / before) * 100);
  if (percent === 0) return <span className="text-codiq-text-muted">{t("home.kpi.same")}</span>;
  const good = percent > 0 !== LOWER_IS_BETTER.has(name);
  return (
    <span className={good ? "text-codiq-success" : "text-codiq-danger"}>
      {t(percent > 0 ? "home.kpi.up" : "home.kpi.down", { percent: Math.abs(percent) })}
    </span>
  );
}

function shown(name: Key, value: number | null = null) {
  if (value === null) return t("home.kpi.none");
  if (name === "latePercent") return t("home.kpi.percent", { percent: number.format(value) });
  if (name === "deliveryHours") return t("home.kpi.hours", { hours: number.format(value) });
  if (name.endsWith("Iqd")) return t("home.kpi.amount", { amount: number.format(value) });
  return number.format(value);
}

const TILES: Array<{ name: Key; label: Parameters<typeof t>[0] }> = [
  { name: "realisedIqd", label: "home.kpi.realised" },
  { name: "upcomingIqd", label: "home.kpi.upcoming" },
  { name: "averageBasketIqd", label: "home.kpi.basket" },
  { name: "deliveryHours", label: "home.kpi.deliveryHours" },
  { name: "newCustomers", label: "home.kpi.newCustomers" },
  { name: "returningCustomers", label: "home.kpi.returningCustomers" },
  { name: "latePercent", label: "home.kpi.late" },
];

export function PeriodIndicators({ storeSlug, query }: { storeSlug: string; query: string }) {
  const [answer, setAnswer] = useState<Answer["indicators"] | null>(null);
  useEffect(() => {
    const store = encodeURIComponent(storeSlug);
    dashboardApi<Answer>(`/api/merchant/stores/${store}/dashboard/indicators?${query}`)
      .then((data) => setAnswer(data.indicators))
      .catch(() => setAnswer(null));
  }, [storeSlug, query]);
  if (!answer) return null;
  const { current, previous } = answer;
  const hint = (name: Key) =>
    name === "realisedIqd"
      ? t("home.kpi.realisedHint", { count: number.format(current.realisedOrders) })
      : name === "upcomingIqd"
        ? t("home.kpi.upcomingHint", { count: number.format(current.upcomingOrders) })
        : name === "latePercent" && current.dueOrders
          ? t("home.kpi.lateHint", {
              late: number.format(current.lateOrders ?? 0),
              due: number.format(current.dueOrders),
            })
          : null;
  return (
    <div data-testid="home-period-indicators" className="mt-4 space-y-2">
      <p className="text-[11px] text-codiq-text-muted">
        <span className="font-bold text-codiq-text-secondary">{t("home.kpi.title")}</span> ·{" "}
        {t("home.kpi.hint")}
      </p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(8.75rem,1fr))] gap-3">
        {TILES.map(({ name, label }) => (
          <div
            key={name}
            data-testid={`home-kpi-${name}`}
            className="rounded-2xl border border-codiq-border bg-codiq-canvas p-3"
          >
            <p className="text-[11px] font-bold text-codiq-text-secondary">{t(label)}</p>
            <p className="mt-1 text-base font-black tabular-nums text-codiq-text sm:text-lg">
              {shown(name, current[name])}
            </p>
            <p className="mt-1 flex flex-wrap gap-x-2 text-[11px]">
              <Change name={name} now={current[name]} before={previous[name]} />
              {hint(name) ? <span className="text-codiq-text-muted">{hint(name)}</span> : null}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
