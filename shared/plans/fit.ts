/** ق-559 — what a plan has room for, in the words the mail and the dashboard both say it with. */
import { countedNoun, type CountedNoun } from "../text/counted-noun.js";
import { isUnlimited } from "./limits.js";

export const FIT_KINDS = ["stores", "categories", "products", "seats"] as const;
export type FitKind = (typeof FIT_KINDS)[number];
export type FitCounts = Record<FitKind, number>;

const NOUNS: Record<FitKind, CountedNoun> = {
  stores: { one: "متجر", two: "متجران", few: "متاجر", many: "متجراً" },
  categories: { one: "قسم", two: "قسمان", few: "أقسام", many: "قسماً" },
  products: { one: "منتج", two: "منتجان", few: "منتجات", many: "منتجاً" },
  seats: { one: "موظف", two: "موظفان", few: "موظفين", many: "موظفاً" },
};
const together = new Intl.ListFormat("ar", { type: "conjunction" });

/** «متجر واحد، و3 أقسام، و30 منتجاً» — the kinds asked for, without those that have no limit. */
export function fitWords(
  counts: Partial<FitCounts>,
  digits: (count: number) => string,
  kinds: readonly FitKind[] = FIT_KINDS
) {
  const said = kinds.flatMap((kind) => {
    const count = counts[kind];
    if (!count || isUnlimited(count)) return [];
    const { number, noun } = countedNoun(count, NOUNS[kind], digits);
    return [number ? `${number} ${noun}` : noun];
  });
  return together.format(said);
}
