/**
 * ق-501 — a store link written from the store's name, in English letters: «متجر النور» → `alnor`.
 * It is only a first suggestion for the sign-up form, which the merchant may change; Arabic does
 * not write its short vowels, so an «a» stands where two letters would otherwise meet unread.
 */
import { STORE_SLUG_PATTERN } from "./slug.js";

const VOWELS: Record<string, string> = {
  ا: "a",
  أ: "a",
  آ: "a",
  إ: "i",
  ع: "a",
  ى: "a",
  ة: "a",
  ە: "a",
  ۆ: "o",
  ێ: "e",
  ئ: "e",
  ؤ: "o",
};
const LETTERS: Record<string, string> = {
  ب: "b",
  پ: "p",
  ت: "t",
  ث: "th",
  ج: "j",
  چ: "ch",
  ح: "h",
  خ: "kh",
  د: "d",
  ذ: "th",
  ر: "r",
  ڕ: "r",
  ز: "z",
  ژ: "zh",
  س: "s",
  ش: "sh",
  ص: "s",
  ض: "d",
  ط: "t",
  ظ: "z",
  غ: "gh",
  ف: "f",
  ڤ: "v",
  ق: "q",
  ك: "k",
  ک: "k",
  گ: "g",
  ل: "l",
  ڵ: "l",
  م: "m",
  ن: "n",
  ه: "h",
  ھ: "h",
};
/** A letter that is a vowel between two others, and a consonant beside a vowel. */
const GLIDES: Record<string, [consonant: string, vowel: string]> = {
  و: ["w", "o"],
  ي: ["y", "i"],
  ی: ["y", "i"],
};
/** What the shop calls itself before its name; left out when a name follows. */
const SHOP_WORDS = ["متجر", "محل", "محلات", "متاجر"];
const LONGEST = 40;

const digit = (letter: string) => String(letter.charCodeAt(0) & 0xf);

function wordInEnglish(word: string): string {
  if (word.length > 4 && word.startsWith("ال")) return `al${wordInEnglish(word.slice(2))}`;
  const letters = word.split("");
  let out = "";
  let run = 0; // consonants since the last vowel
  let opened = false; // whether the word has had a vowel yet
  letters.forEach((letter, index) => {
    const next = letters[index + 1];
    const glide = GLIDES[letter];
    const asVowel = glide && run > 0 && !(next && VOWELS[next]);
    const vowel = VOWELS[letter] ?? (asVowel ? glide[1] : undefined);
    if (vowel) {
      out += out.endsWith(vowel) ? "" : vowel;
      run = 0;
      opened = true;
      return;
    }
    const consonant = LETTERS[letter] ?? glide?.[0];
    if (!consonant) {
      out += letter;
      return;
    }
    const alone = opened ? 2 : 1;
    if (run >= alone && (run - alone) % 2 === 0) out += "a";
    out += consonant;
    run += 1;
  });
  return out;
}

/** The link, or an empty text while the name holds nothing to write one from. */
export function slugFromName(name: string): string {
  const words = name
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640\u200c-\u200f]/g, "")
    .replace(/[٠-٩۰-۹]/g, digit)
    .replace(/[^a-z0-9\u0621-\u064a\u066e-\u06d5]+/g, " ")
    .trim()
    .split(" ");
  const named = words.length > 1 && SHOP_WORDS.includes(words[0]) ? words.slice(1) : words;
  const slug = named
    .map(wordInEnglish)
    .join("-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .slice(0, LONGEST)
    .replace(/^-|-$/g, "");
  if (!slug) return "";
  return STORE_SLUG_PATTERN.test(slug) ? slug : `${slug}-shop`;
}
