/**
 * Ideas study ج-7 — the delivery window beside a governorate's fee: from–to days, saved when he
 * leaves the pair (not when he moves from one box to the other). Both filled sets it, both
 * emptied clears it; anything else is explained and kept on screen rather than sent.
 */
import { useEffect, useState } from "react";
import { arDeliveryDays as words } from "@/i18n/ar-delivery-days";

type Days = { min: number; max: number } | null;
const INPUT =
  "w-12 rounded-lg border border-codiq-border-strong bg-codiq-surface px-1.5 py-1 text-center " +
  "text-xs font-semibold text-codiq-text outline-none focus:border-codiq-accent";

const day = (text: string) => (/^\d{1,2}$/.test(text) ? Number(text) : null);

/** What the pair means: a window, a clear, or a mistake to explain. */
function readDays(min: string, max: string): Days | "invalid" {
  if (!min.trim() && !max.trim()) return null;
  const from = day(min.trim());
  const to = day(max.trim());
  return from === null || to === null || from > to || to > 30 ? "invalid" : { min: from, max: to };
}

export function DaysField(props: {
  governorate: string;
  minDays: number | null;
  maxDays: number | null;
  disabled: boolean;
  onSave: (days: Days) => void;
  onInvalid: (message: string) => void;
}) {
  const [min, setMin] = useState(props.minDays?.toString() ?? "");
  const [max, setMax] = useState(props.maxDays?.toString() ?? "");
  useEffect(() => {
    setMin(props.minDays?.toString() ?? "");
    setMax(props.maxDays?.toString() ?? "");
  }, [props.minDays, props.maxDays]);
  function commit() {
    const days = readDays(min, max);
    if (days === "invalid") return props.onInvalid(words.invalid);
    if (days?.min === props.minDays && days?.max === props.maxDays) return;
    if (days === null && props.minDays === null) return;
    props.onSave(days);
  }
  const field = (value: string, set: (text: string) => void, edge: "min" | "max") => (
    <input
      data-testid={`delivery-days-${edge}-${props.governorate}`}
      aria-label={`${words.label} — ${edge === "min" ? words.from : words.to}`}
      inputMode="numeric"
      className={INPUT}
      value={value}
      disabled={props.disabled}
      onChange={(event) => set(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
      }}
    />
  );
  return (
    <div
      className="flex basis-full items-center gap-1.5 text-xs font-semibold text-codiq-text-muted"
      onBlur={(event) => {
        // Moving from «من» to «إلى» is not leaving the pair.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) commit();
      }}
    >
      <span>{words.label}</span>
      <span>{words.from}</span>
      {field(min, setMin, "min")}
      <span>{words.to}</span>
      {field(max, setMax, "max")}
      <span>{words.days}</span>
    </div>
  );
}
