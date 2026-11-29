/**
 * The one written exception to the line limit (review batch 15): a line whose length is ONE
 * string the formatter cannot break — a message, a test's description, a `className`, a URL —
 * with at most a key before it and punctuation after. Cutting it into a concatenation would
 * not make it shorter to read, and would stop a search for the text from finding it (a
 * person reporting «تعذر حفظ المنتج» is found by grepping those words). Everything else over
 * the limit — code, and comments, which can always wrap — still counts.
 */
/** `<div className="…">` is its class list: drop the indentation and the element's name. */
const untagged = (line) => {
  const text = line.trimStart();
  const space = text.search(/\s/);
  return text.startsWith("<") && space > 1 ? text.slice(space).trimStart() : text;
};
const KEY = /^(?:[\w$.\][]+\s*(?:[:=]|\?\?|\|\|)\s*|return\s+|[\w$.]+\(|\?\s*|:\s*)/;
const TAIL = /[\s,;)\]}>/]*$/;
// one string — a template literal is one token to the formatter too, `${…}` and all
const LITERAL = /^\{?(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)\}?$/;
const URL_ONLY = /^\s*(?:\/\/|\*)?\s*\S*https?:\/\/\S+\s*$/;
export const unbreakable = (line) =>
  LITERAL.test(untagged(line).replace(KEY, "").replace(TAIL, "")) || URL_ONLY.test(line);
