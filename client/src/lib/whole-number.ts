/**
 * Numbers a person types into a money or count field. The dinar has no fractions, and the
 * two mistakes this guards against both cost money: an emptied field read as 0 (free
 * delivery, a free plan) and a decimal point dropped as if it were a digit separator
 * («5000.00» read as 500000).
 */

/** Arabic-Indic (٠-٩) and Eastern Arabic-Indic (۰-۹) keyboards type these. */
export function toAsciiDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

/** «1,500,000» shape: 1–3 digits, then one or more separator + exactly 3 digits. */
function isGrouped(ascii: string): boolean {
  const groups = ascii.split(/[.,٬]/);
  return (
    groups.length > 1 &&
    /^\d{1,3}$/.test(groups[0]) &&
    groups.slice(1).every((group) => /^\d{3}$/.test(group))
  );
}

/**
 * «1,500,000», «1.500.000» and «1٬500٬000» group thousands; any other «.» or «٫» starts a
 * fraction, which the dinar does not have and is dropped.
 */
export function integerPart(text: string): string {
  const ascii = toAsciiDigits(text).trim().replace(/\s/g, "");
  if (isGrouped(ascii)) return ascii.replace(/\D/g, "");
  const cut = ascii.search(/[.٫]/);
  return (cut < 0 ? ascii : ascii.slice(0, cut)).replace(/[,٬]/g, "");
}

/** A non-negative whole number, or null when the field is blank or holds anything else. */
export function wholeNumber(text: string): number | null {
  const digits = integerPart(text);
  if (!/^\d+$/.test(digits)) return null;
  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : null;
}

/** A point on the map: a number with its fraction, in either digits; null for anything else. */
export function decimalNumber(text: string): number | null {
  const ascii = toAsciiDigits(text).trim().replace("\u066b", ".");
  return /^-?\d+\.?\d*$/.test(ascii) ? Number(ascii) : null;
}

/** As `wholeNumber`, for a form that refuses to send rather than send a 0 nobody typed. */
export function requireWhole(text: string, field: string): number {
  const value = wholeNumber(text);
  if (value === null) throw new Error(`«${field}» يجب أن يكون رقماً صحيحاً غير سالب.`);
  return value;
}
