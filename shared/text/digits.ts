/** A number typed ١٢٣ (or ۱۲۳, the Persian and Kurdish keyboards) in the digits 123 (ق-567). */
export const toAsciiDigits = (text: string) =>
  text.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));
