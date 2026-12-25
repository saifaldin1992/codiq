import { useState } from "react";

/**
 * Baghdad wall-clock time for every date and time a person types or reads in the dashboards
 * (review batch 7, ت-١). The owner's rule: days and months are Baghdad's (UTC+3 all year — Iraq
 * has kept no daylight saving since 2008), whatever zone the browser happens to be in.
 *
 * Before this file each screen did its own sum: «the day» was UTC midnight on some screens (an
 * order at 01:00 in Baghdad fell on yesterday), the browser's midnight on others, and a stored
 * instant read back into a `datetime-local` field as UTC and saved again as local time moved
 * three hours on every save. One module, so the screens cannot disagree again — the guard
 * `baghdad-time.guard.mjs` refuses a day bound or a `datetime-local` conversion written anywhere
 * else.
 */
export const BAGHDAD_OFFSET = "+03:00";
const OFFSET_MS = 3 * 60 * 60 * 1000;

/** The Baghdad calendar day of an instant, as YYYY-MM-DD. */
export function baghdadDayOf(value: string | Date): string {
  return new Date(new Date(value).getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** Today in Baghdad (or `offsetDays` from it), as YYYY-MM-DD — what a `type="date"` input holds. */
export function baghdadToday(offsetDays = 0): string {
  return baghdadDayOf(new Date(Date.now() + offsetDays * 86_400_000));
}

/** This month in Baghdad, as YYYY-MM. */
export function baghdadMonthKey(): string {
  return baghdadToday().slice(0, 7);
}

/** The first day of this Baghdad month, as YYYY-MM-DD. */
export function baghdadMonthStart(): string {
  return `${baghdadMonthKey()}-01`;
}

/** The instant a Baghdad day begins — the `from` of a range. */
export function dayStartIso(day: string): string {
  return new Date(`${day}T00:00:00.000${BAGHDAD_OFFSET}`).toISOString();
}

/** The last millisecond of a Baghdad day — the `to` of a range, so the chosen day is whole. */
export function dayEndIso(day: string): string {
  return new Date(`${day}T23:59:59.999${BAGHDAD_OFFSET}`).toISOString();
}

/** Whole days, `from` to `to`; null while either field is empty: there is no range to ask for. */
export function dayRange(from: string, to: string) {
  return from && to ? { from: dayStartIso(from), to: dayEndIso(to) } : null;
}

/** A stored instant as the YYYY-MM-DDTHH:mm a `datetime-local` input shows, in Baghdad. */
export function toBaghdadInput(iso: string | null | undefined): string {
  return iso ? new Date(new Date(iso).getTime() + OFFSET_MS).toISOString().slice(0, 16) : "";
}

/** What a `datetime-local` input holds, read as Baghdad time, as an ISO instant. */
export function fromBaghdadInput(value: string): string {
  return new Date(`${value}:00${BAGHDAD_OFFSET}`).toISOString();
}

/** A YYYY-MM-DD (or YYYY-MM) as a Date safe to FORMAT in any zone: noon in Baghdad. */
export function dayForDisplay(day: string): Date {
  return new Date(`${day.length === 7 ? `${day}-01` : day}T12:00:00${BAGHDAD_OFFSET}`);
}

/** A date range from the first of this Baghdad month to today, as two `type="date"` values. */
export function useMonthToDate() {
  const [from, setFrom] = useState(baghdadMonthStart);
  const [to, setTo] = useState(() => baghdadToday());
  return { from, setFrom, to, setTo };
}

/**
 * Every date SHOWN is shown in Baghdad (owner's decision, 2026-11-28). Called once in main.tsx,
 * before the first render: a date-formatting call that names no `timeZone` — `Intl.DateTimeFormat`,
 * `toLocaleString`, `toLocaleDateString`, `toLocaleTimeString` on a Date — gets Baghdad's, so a
 * browser abroad shows the shop's day and hour. One place instead of 64 call sites; a call that
 * names its own zone keeps it, and numbers (`Number#toLocaleString`) are not touched.
 */
export const BAGHDAD_ZONE = "Asia/Baghdad";
type Scope = { Intl: typeof Intl; Date: DateConstructor };
const DATE_METHODS = ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"] as const;

export function showDatesInBaghdad(scope: Scope = globalThis as unknown as Scope) {
  const Native = scope.Intl.DateTimeFormat as typeof Intl.DateTimeFormat & { baghdad?: true };
  if (Native.baghdad) return;
  const zoned = (options?: Intl.DateTimeFormatOptions) =>
    options?.timeZone ? options : { ...options, timeZone: BAGHDAD_ZONE };
  const DateTimeFormat = function (
    locales?: string | string[],
    options?: Intl.DateTimeFormatOptions
  ) {
    return new Native(locales, zoned(options));
  } as unknown as typeof Intl.DateTimeFormat & { baghdad?: true };
  Object.defineProperty(DateTimeFormat, "prototype", { value: Native.prototype });
  DateTimeFormat.supportedLocalesOf = Native.supportedLocalesOf;
  DateTimeFormat.baghdad = true;
  scope.Intl.DateTimeFormat = DateTimeFormat;
  for (const name of DATE_METHODS) {
    const original = scope.Date.prototype[name];
    scope.Date.prototype[name] = function (
      this: Date,
      locales?: string | string[],
      options?: Intl.DateTimeFormatOptions
    ) {
      return original.call(this, locales, zoned(options));
    };
  }
}
