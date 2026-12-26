/** ق-529 — how long ago, and for how long, in the language's own plurals: «قبل ١٠ دقائق». */
import type { MessageKey } from "@/i18n/ar";
import { t } from "@/i18n";
import { LOCALE } from "@/lib/locale";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The largest whole unit, a minute at the least. */
function inUnits(ms: number): [number, "minute" | "hour" | "day"] {
  if (ms >= DAY) return [Math.floor(ms / DAY), "day"];
  if (ms >= HOUR) return [Math.floor(ms / HOUR), "hour"];
  return [Math.max(1, Math.floor(ms / MINUTE)), "minute"];
}

const passed = (from: string | Date, to: string | Date) =>
  new Date(to).valueOf() - new Date(from).valueOf();

export function ago(at: string | Date): string {
  const [size, unit] = inUnits(passed(at, new Date()));
  return new Intl.RelativeTimeFormat(LOCALE).format(-size, unit);
}

export function lasting(from: string | Date, to: string | Date): string {
  const [size, unit] = inUnits(passed(from, to));
  return new Intl.NumberFormat(LOCALE, { style: "unit", unit, unitDisplay: "long" }).format(size);
}

/** «متجران», «٣ متاجر»: the words of `name` for this many. */
export function counted(name: "monitor.stores" | "monitor.tries", n: number): string {
  const form = new Intl.PluralRules(LOCALE).select(n);
  return t(`${name}.${form}` as MessageKey, { n });
}
