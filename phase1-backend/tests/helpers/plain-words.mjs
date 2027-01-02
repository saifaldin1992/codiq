/**
 * ق-487 — the words a person reads on Codiq, checked one text at a time.
 *
 *   OLD_NAMES  — a thing has ONE name; the other names it had are refused wherever a text is
 *                written, the server's messages and mail included.
 *   PROGRAMMER — words of the people who build the platform, refused in the same places.
 *   latinWords — in a screen, Latin letters are for a company's own name, a file's kind, a key
 *                on the keyboard, or an example of what to type.
 *   DIALECT    — the market speaks one Arabic, the one the rest of the platform speaks.
 *   oldDigits  — a number is written 123, in every text (ق-567).
 *
 * A word is compared bare: without its vowels, and with or without «و», «ف», «ب», «ل», «ك» and
 * «ال» before it. An entry of two words is two words that follow each other.
 */
const owned = (...words) =>
  words.flatMap((word) => ["", "ك", "ه", "ها", "نا", "هم", "ي"].map((end) => word + end));

/** [what is refused, what is written in its place] */
const OLD_NAMES = [
  [[...owned("عميل", "عملائ"), "عميلا", "عميلين", "عميلان", "عملاء"], "زبون، أو زبائن"],
  [["خطة", "خطط", ...owned("خطت").slice(1)], "باقة، أو باقات"],
  [["كلمة سر", "كلمات سر"], "كلمة المرور"],
  [["نقطة بيع", "نقاط بيع"], "الكاشير"],
  [["نطاقا", ...owned("نطاق", "نطاقات")], "دومين"],
  [["متغير", "متغيرا", "متغيرات", "متغيرين"], "خيار، أو قياس أو لون"],
  [owned("كتالوج"), "المنتجات"],
  [["قدرة", "قدرات"], "ميزة"],
  [["معرف", "معرفا", "معرفات"], "رقم، أو رابط"],
  [["مقاس", "مقاسات"], "قياس"],
  [owned("مناديب"), "مندوبين"],
  [["قائمة رغبات", ...owned("قائمة رغبات").slice(1)], "المفضلة"],
  [["SKU"], "الرمز"],
  [["Codiq"], "كودك"], // ق-489: in Arabic the platform's name is in Arabic letters
];

/** Two words of which the first alone is an old name, and together are the right one. */
const RIGHT = new Set(["خطة تقسيط", "زين كاش"]);

const PROGRAMMER = [
  "خادم",
  "قاعدة بيانات",
  "واجهة برمجية",
  "ترويسة",
  "طابور",
  "مهيأ",
  "مهيأة",
  "تهيئة",
  "حقن",
  "نقطة أساس",
  "نقاط أساس",
  "علم ميزة",
  "أعلام ميزات",
  "رمز علم",
  "قيمة منطقية",
  ..."API JSON UUID SMTP SMS HMAC BOM MB KB".split(" "),
  ..."Outbox Webhook Webhooks webhook webhooks Measurement token cache".split(" "),
];

const DIALECT = new Set(
  (
    "شنو شلون شكد شكو ليش وين منو هسه هسة هسع باجر اكو أكو ماكو مالتك مالت هواي هواية كلش كلشي " +
    "هيج وياك وياه وياها عدنا عدك إلنا هاي اللي راح لسه لسة بعدك خوش زين تدلل نورت يلا تكدر نكدر " +
    "شوف شوفي ندز حط خلي عوف بلش بلشت شوية شي بس مو لازم" +
    " باقيلك باقيلكم باقيلي باقيله"
  ).split(" ")
);

/** Names that stay in their own letters: companies, kinds of files, keys. */
const LATIN_NAMES = new Set(
  (
    "Google Analytics Authenticator Sheets Meta TikTok Snapchat Samsung Excel FIB " +
    "PNG JPEG JPG WebP SVG PDF ZIP CSV QR MP4 WebM MOV " +
    "Enter Esc Ctrl"
  ).split(" ")
);

/** An example of what to type, or an address: «shop.example.com», «SAVE10», «07XXXXXXXXX». */
const EXAMPLE = /[^\s«»()،؛:]*(?:[0-9@/._#…]|-[a-z])[^\s«»()،؛:]*/gu;
/** Arabic letters (the Kurdish and Persian ones too) with their vowels, or Latin letters. */
const WORD = /[\u0621-\u0652\u0670-\u06D3]+|[A-Za-z]+/gu;
const VOWELS = /\p{M}|\u0640/gu;

/** Every way to read a word without what is joined to its front. */
function readings(word, leads) {
  let all = [word];
  for (const lead of leads)
    all = all.concat(all.filter((form) => lead.test(form)).map((form) => form.replace(lead, "")));
  return all;
}
const JOINED = [/^[وف]/u, /^[بلك]/u, /^(?:ال|لل)/u];
const ARTICLE = [/^(?:ال|لل)/u];

/** The text's words, each with its readings alone and together with the word after it. */
function wordsOf(text) {
  const found = [...text.matchAll(WORD)].map(({ 0: said, index }) => ({
    said,
    bare: said.replace(VOWELS, ""),
    from: index,
    to: index + said.length,
  }));
  return found.map((word, at) => {
    const next = found[at + 1];
    const follows = next && /^\s+$/u.test(text.slice(word.to, next.from));
    const ends = follows ? readings(next.bare, ARTICLE) : [];
    const alone = readings(word.bare, JOINED);
    const pairs = alone.flatMap((form) => ends.map((end) => `${form} ${end}`));
    return { ...word, alone, pairs, right: pairs.some((pair) => RIGHT.has(pair)) };
  });
}

const heldBy = (words, list) =>
  words.find(
    ({ alone, pairs, right }) =>
      !right && (alone.some((form) => list.has(form)) || pairs.some((pair) => list.has(pair)))
  );

const NAMES = OLD_NAMES.map(([old, now]) => [new Set(old), now]);
const BUILDERS = new Set(PROGRAMMER);

export function latinWords(text) {
  return (text.replace(EXAMPLE, " ").match(/[A-Za-z]{2,}/g) ?? []).filter(
    (found) => !LATIN_NAMES.has(found)
  );
}

function dialectWord(words) {
  return words.find(
    ({ bare, right }) =>
      !right && (/[گچ]/u.test(bare) || readings(bare, [/^[وف]/u]).some((form) => DIALECT.has(form)))
  );
}

export const oldDigits = (text) =>
  /[٠-٩۰-۹]/u.test(text) ? ["a number in the other digits — write it 123"] : [];

export function oldNames(text) {
  const words = wordsOf(text);
  return NAMES.flatMap(([old, now]) => {
    const found = heldBy(words, old);
    return found ? [`«${found.said}» — write ${now}`] : [];
  });
}

/** What is wrong with one text, or nothing. `screen`: a text of the client; `market`: of the market. */
export function plainWordProblems(text, { screen = false, market = false } = {}) {
  const problems = oldNames(text);
  const words = wordsOf(text);
  const built = heldBy(words, BUILDERS);
  if (built) problems.push(`«${built.said}» is a programmer's word`);
  if (screen) for (const found of latinWords(text)) problems.push(`«${found}» is not Arabic`);
  const said = market ? dialectWord(words) : null;
  if (said) problems.push(`«${said.said}» — the market writes standard Arabic`);
  return problems;
}
