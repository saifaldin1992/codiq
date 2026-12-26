/**
 * Arabic tamyiz — the counted noun changes shape with its number, and one bare singular for every
 * count («حتى ٣ متجر») is ungrammatical:
 *   1        → singular + واحد            «متجر واحد»، «قطعة واحدة»
 *   2        → dual, and the numeral drops «متجرين»
 *   3 – 10   → جمع قلة                    «٣ متاجر»
 *   ≥100 round → مضاف إليه مجرور, which is the bare singular «٥٠٠ منتج»
 *   otherwise (11+) → مفرد منصوب          «١١ متجرًا»
 * `number: null` is how 1 and 2 leave the digit out: the noun itself carries the count there.
 */
export type CountedNoun = { one: string; two: string; few: string; many: string };

export function countedNoun(
  count: number,
  forms: CountedNoun,
  digits: (count: number) => string
): { number: string | null; noun: string } {
  if (count === 1)
    return { number: null, noun: `${forms.one} ${forms.one.endsWith("ة") ? "واحدة" : "واحد"}` };
  if (count === 2) return { number: null, noun: forms.two };
  if (count >= 3 && count <= 10) return { number: digits(count), noun: forms.few };
  if (count >= 100 && count % 100 === 0) return { number: digits(count), noun: forms.one };
  return { number: digits(count), noun: forms.many };
}
