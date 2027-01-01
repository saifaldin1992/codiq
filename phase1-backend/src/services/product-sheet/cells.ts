/**
 * ق-495 — what a merchant writes in a cell of the products file, as the value it stands for:
 * a number in either digits and with a thousands mark, «نعم» or «لا», and an option's qualities
 * as «اللون: أحمر، القياس: كبير». What a cell does not say is refused, never guessed.
 */
import { toAsciiDigits } from "../../../../shared/text/digits.js";

const YES = new Set(["true", "1", "نعم"]);
const NO = new Set(["false", "0", "لا"]);

export function parseBooleanCell(value: string, fallback: boolean): boolean | null {
  const cell = value.trim().toLowerCase();
  if (cell === "") return fallback;
  if (YES.has(cell)) return true;
  return NO.has(cell) ? false : null;
}

/** «٢٥٬٠٠٠», «25,000» and «25000» are one number. */
function latinDigits(text: string): string {
  const latin = toAsciiDigits(text);
  const groups = latin.split(/[,٬]/);
  const grouped = groups.every((group, at) => (at ? /^\d{3}$/ : /^\d{1,3}$/).test(group));
  return grouped ? groups.join("") : latin;
}

/** The most a price or a stock holds: the number the product's own screen refuses past. */
const NUMBER_MAX = 2_147_483_647;
export const NUMBER_TOO_LARGE = "too large";

/** undefined for a cell that is not a whole number; `fallback` for an empty one. */
export function parseIntegerCell(
  value: string,
  fallback: number | null
): number | null | undefined | typeof NUMBER_TOO_LARGE {
  const cell = latinDigits(value.trim());
  if (cell === "") return fallback; // null fallback = required
  if (!/^[0-9]+$/.test(cell)) return undefined;
  const parsed = Number(cell);
  return parsed > NUMBER_MAX ? NUMBER_TOO_LARGE : parsed;
}

const OPTIONS_MAX = 2000;

/** null for a cell that is not in either form: words, or the JSON an export writes. */
export function parseOptionsCell(value: string): Record<string, unknown> | null {
  const cell = value.trim();
  if (!cell) return {};
  if (cell.length > OPTIONS_MAX || cell.startsWith("[")) return null;
  if (cell.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(cell);
      return typeof parsed === "object" && parsed !== null ? { ...parsed } : null;
    } catch {
      return null;
    }
  }
  const pairs = cell.split(/[،,؛;\n]/).map((pair) => {
    const colon = pair.indexOf(":");
    return [pair.slice(0, Math.max(0, colon)).trim(), pair.slice(colon + 1).trim()] as const;
  });
  return pairs.every(([name, said]) => name && said) ? Object.fromEntries(pairs) : null;
}

/** The same, the other way: words when they read back as the same qualities, else the JSON. */
export function optionsCell(options: Record<string, unknown>): string {
  if (!Object.keys(options).length) return "";
  const words = Object.entries(options)
    .map(([name, said]) => `${name}: ${said}`)
    .join("، ");
  const json = JSON.stringify(options);
  return JSON.stringify(parseOptionsCell(words)) === json ? words : json;
}

export const booleanCell = (value: boolean) => (value ? "نعم" : "لا");
