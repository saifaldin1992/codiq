/**
 * ق-162, ق-403 — the nineteen governorates, in ONE place, with their Arabic and Kurdish names.
 * The database holds the same list (`governorates`), and `market-foundation.integration` compares
 * the two: a governorate is added by a migration and a line here, together.
 *
 * ============================================================================
 * WHAT WAS BROKEN, AND HOW COMPLETELY
 * ============================================================================
 *
 * The list lived twice and nothing made the copies agree:
 *
 *   · `store-bootstrap.service.ts` seeded every new store's delivery rates with
 *     ENGLISH keys — `Baghdad`, `Basra`, `Dhi Qar`…
 *   · `DeliveryRatesManager.tsx` carried a private `GOVERNORATE_LABELS` map so
 *     the MERCHANT saw «بغداد» while the stored key stayed `Baghdad`. Correct,
 *     and invisible to anyone reading the server.
 *
 * And the SHOPPER typed his governorate into a free-text field labelled
 * «المحافظة», which `deliveryRateForGovernorate` then matched against the
 * stored key with an exact string comparison.
 *
 * So an Iraqi shopper on an Arabic-first storefront typed «بغداد», no row
 * matched, and checkout answered `422 DELIVERY_UNAVAILABLE_FOR_GOVERNORATE` —
 * in English, with a full cart and a typed address. **No real customer could
 * complete an order on any store**, unless he happened to type `Baghdad`
 * letter-for-letter in a language the shop is not written in.
 *
 * It was invisible to CI for the same reason the phone bug was: every test
 * wrote `"Baghdad"`, because the seed wrote `"Baghdad"`. The tests agreed with
 * the code, and both disagreed with the form.
 *
 * ============================================================================
 * THE SHAPE OF THE FIX
 * ============================================================================
 *
 * The stored KEY stays English and stays exactly what it was — every existing
 * row, every enabled rate, every saved address keeps working, and no migration
 * is needed. What changes is that the Arabic name is now a fact the SERVER
 * knows, so it can be offered to the shopper as a choice rather than demanded
 * from him as a guess, and so the two lists can never drift apart again.
 */
import { normalizeArabicV2 } from "../search/arabic-normalize.js";

export interface Governorate {
  /** The stored value. Never translated, never renamed: rows depend on it. */
  key: string;
  /** What an Iraqi reads. The only form that should ever reach a shopper. */
  ar: string;
  /** What a Kurdish speaker reads and types (Sorani). Accepted wherever the Arabic name is. */
  ku: string;
}

/**
 * Order matters: it is the order a merchant sees his rates in, and the order a
 * shopper sees the choices in. Baghdad and Basra first because that is where
 * the orders are, then the rest alphabetically by their Arabic name.
 */
export const GOVERNORATES: readonly Governorate[] = [
  { key: "Baghdad", ar: "بغداد", ku: "بەغدا" },
  { key: "Basra", ar: "البصرة", ku: "بەسرە" },
  { key: "Erbil", ar: "أربيل", ku: "هەولێر" },
  { key: "Al Anbar", ar: "الأنبار", ku: "ئەنبار" },
  { key: "Babylon", ar: "بابل", ku: "بابل" },
  { key: "Dhi Qar", ar: "ذي قار", ku: "زیقار" },
  { key: "Diyala", ar: "ديالى", ku: "دیالە" },
  { key: "Dohuk", ar: "دهوك", ku: "دهۆک" },
  { key: "Halabja", ar: "حلبجة", ku: "هەڵەبجە" },
  { key: "Karbala", ar: "كربلاء", ku: "کەربەلا" },
  { key: "Kirkuk", ar: "كركوك", ku: "کەرکووک" },
  { key: "Maysan", ar: "ميسان", ku: "مەیسان" },
  { key: "Muthanna", ar: "المثنى", ku: "موسەننا" },
  { key: "Najaf", ar: "النجف", ku: "نەجەف" },
  { key: "Nineveh", ar: "نينوى", ku: "نەینەوا" },
  { key: "Al-Qadisiyyah", ar: "القادسية", ku: "قادسیە" },
  { key: "Saladin", ar: "صلاح الدين", ku: "سەڵاحەدین" },
  { key: "Sulaymaniyah", ar: "السليمانية", ku: "سلێمانی" },
  { key: "Wasit", ar: "واسط", ku: "واست" },
] as const;

/** The keys, in the same order — what `createStoreFoundation` seeds. */
export const GOVERNORATE_KEYS: readonly string[] = GOVERNORATES.map((g) => g.key);

const BY_KEY = new Map(GOVERNORATES.map((g) => [g.key, g]));
const BY_NAME = new Map(
  GOVERNORATES.flatMap((g) => [g.ar, g.ku].map((name) => [normalizeArabicV2(name), g]))
);

/** The Arabic name for a stored key, or the key itself if it is not one of ours. */
export function governorateLabel(key: string): string {
  return BY_KEY.get(key)?.ar ?? key;
}

/**
 * Whatever a person typed or a client sent → the stored key, or `null`.
 *
 * Accepts the English key, the Arabic or Kurdish name, and the definite article dropped —
 * a person writes «بصرة» as often as «البصرة». It NEVER throws: the caller
 * decides what an unknown governorate means, and for a saved address written
 * before this existed the answer must stay «pass it through untouched» rather
 * than «reject an address the shopper has used for months».
 */
export function toGovernorateKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (BY_KEY.has(trimmed)) return trimmed;
  // «اربيل» for «أربيل», and either name on either keyboard (ق-403).
  const typed = normalizeArabicV2(trimmed);
  // «بصرة» for «البصرة», and the reverse.
  const other = typed.startsWith("ال") ? typed.slice(2) : `ال${typed}`;
  return (BY_NAME.get(typed) ?? BY_NAME.get(other))?.key ?? null;
}
