/** The small pieces the merchant's home is built from. */
import { type LucideIcon, TrendingDown, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import { numberFormat as number } from "@/lib/locale";

export const PAYMENT_LABEL: Record<string, string> = {
  cod: "الدفع عند الاستلام",
  zaincash: "زين كاش",
  asiahawala: "آسيا حوالة",
  fib: "FIB",
  cash: "نقداً (الكاشير)",
  legacy: "—",
  market_card: "بطاقة (السوق)",
  market_instalments: "أقساط (السوق)",
  market_partner: "التطبيق الشريك",
};

/** «مقارنة بالأمس» — a ratio, or an honest word when there is nothing to compare with. */
export function Delta({
  today,
  yesterday,
  invert = false,
}: {
  today: number;
  yesterday: number;
  invert?: boolean;
}) {
  if (yesterday === 0 && today === 0)
    return (
      <span className="text-[11px] font-semibold text-codiq-text-muted">لا شيء أمس ولا اليوم</span>
    );
  if (yesterday === 0)
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-codiq-success">
        <TrendingUp className="h-3 w-3" />
        جديد اليوم — لا شيء أمس
      </span>
    );
  const pct = Math.round(((today - yesterday) / yesterday) * 100);
  if (pct === 0)
    return <span className="text-[11px] font-semibold text-codiq-text-muted">كالأمس تماماً</span>;
  const up = pct > 0;
  const good = invert ? !up : up;
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-bold ${good ? "text-codiq-success" : "text-codiq-danger"}`}
    >
      {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {number.format(Math.abs(pct))}٪ مقارنة بالأمس
    </span>
  );
}

export function Kpi({
  label,
  value,
  icon: Icon,
  children,
  testId,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  children: React.ReactNode;
  testId: string;
}) {
  return (
    <Card as="article" data-testid={testId}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-codiq-text-secondary">{label}</p>
        <IconTile icon={Icon} size="sm" />
      </div>
      <p className="mt-3 text-xl sm:text-2xl font-black tabular-nums tracking-[-0.02em] text-codiq-text">
        {value}
      </p>
      <div className="mt-2">{children}</div>
    </Card>
  );
}

export function Bars({
  rows,
  empty,
}: {
  rows: { label: string; count: number; hint?: string }[];
  empty: string;
}) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  if (!rows.length) return <p className="text-xs text-codiq-text-muted">{empty}</p>;
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li key={row.label} className="text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-codiq-text">{row.label}</span>
            <span className="tabular-nums text-codiq-text-muted">
              {number.format(row.count)}
              {row.hint ? ` · ${row.hint}` : ""}
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-codiq-neutral-soft">
            <div
              className="h-full rounded-full bg-codiq-accent"
              style={{ width: `${Math.max(3, (row.count / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Panel({
  title,
  hint,
  children,
  testId,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <Card as="section" data-testid={testId}>
      <h3 className="text-sm font-black text-codiq-text">{title}</h3>
      <p className="mt-0.5 text-[11px] text-codiq-text-muted">{hint}</p>
      <div className="mt-4">{children}</div>
    </Card>
  );
}
