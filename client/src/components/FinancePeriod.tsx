/** ق-386 — the period of a finance report, its two dates and a refresh. */
import { arSharedPieces as words } from "@/i18n/ar-shared-pieces";
import type { ReactNode } from "react";
import { RefreshButton } from "@/components/RefreshButton";
import { DateField } from "@/components/ui/date-field";
import { Input } from "@/components/ui/input";
import type { useMonthToDate } from "@/lib/baghdad-time";

function Day(props: { label: string; value: string; onPick: (day: string) => void }) {
  return (
    <label className="block space-y-1 text-[11px] font-semibold text-codiq-text-secondary">
      <span>{props.label}</span>
      <DateField
        as={Input}
        type="date"
        value={props.value}
        onChange={(event) => props.onPick(event.target.value)}
        className="h-9"
      />
    </label>
  );
}

export function FinancePeriod(props: {
  period: Pick<ReturnType<typeof useMonthToDate>, "from" | "setFrom" | "to" | "setTo">;
  onRefresh: () => void;
  title: ReactNode;
}) {
  const { from, setFrom, to, setTo } = props.period;
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      {props.title}
      <div className="flex flex-wrap items-end gap-2">
        <Day label={words.from} value={from} onPick={setFrom} />
        <Day label={words.to} value={to} onPick={setTo} />
        <RefreshButton iconOnly onClick={props.onRefresh} />
      </div>
    </div>
  );
}
