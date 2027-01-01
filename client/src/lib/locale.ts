/**
 * Phase 22 — dates, numbers and money on every screen, formatted with the platform's one LOCALE
 * (shared/text/locale.ts, digits 123) and not a literal in each screen (pnpm locale:guard).
 *
 * The formatters most screens defined for themselves live here too, built once. They are built
 * while the app loads, before `showDatesInBaghdad` runs, so the two dates name their zone.
 */
import { LOCALE } from "@shared/text/locale";
import { t } from "@/i18n";
import { BAGHDAD_ZONE } from "./baghdad-time";

export { LOCALE };

/** Plain grouped numbers: 1,250,000. */
export const numberFormat = new Intl.NumberFormat(LOCALE);

/** A day and a time: «09/12/2026، 3:05 م». */
export const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: BAGHDAD_ZONE,
});

/** An hour alone: «3:05 م». */
const clockFormat = new Intl.DateTimeFormat(LOCALE, {
  timeStyle: "short",
  timeZone: BAGHDAD_ZONE,
});

/** A day alone. */
export const dayFormat = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: "medium",
  timeZone: BAGHDAD_ZONE,
});

/** «1,250» */
export const num = (value: number) => numberFormat.format(value);

/** «1,250 د.ع»; an amount below zero carries its sign before it. */
export const iqd = (amount: number) =>
  t(amount < 0 ? "money.minus" : "money.iqd", { amount: num(Math.abs(amount)) });

/** The day of a stored instant, in Baghdad. */
export const day = (iso: string | number | Date) => dayFormat.format(new Date(iso));

/** The hour of a stored instant, in Baghdad. */
export const clock = (iso: string | number | Date) => clockFormat.format(new Date(iso));

/** The day and the time of a stored instant, in Baghdad. */
export const dayTime = (iso: string | number | Date) => dateTimeFormat.format(new Date(iso));
