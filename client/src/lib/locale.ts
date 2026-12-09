/**
 * Phase 22 — the one place the platform's locale is named. Dates, numbers and money are
 * formatted with LOCALE, not a literal "ar-IQ" in each screen (pnpm locale:guard), so a second
 * language (P27-9) changes this file, not 116.
 *
 * The formatters most screens defined for themselves live here too, built once.
 */
export const LOCALE = "ar-IQ";

/** Plain grouped numbers: 1٬250٬000. */
export const numberFormat = new Intl.NumberFormat(LOCALE);

/** A day and a time: «٩ كانون الأول ٢٠٢٦، ٣:٠٥ م». */
export const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: "medium",
  timeStyle: "short",
});

/** A day alone. */
export const dayFormat = new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium" });
