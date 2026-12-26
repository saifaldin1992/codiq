/**
 * ق-521 — the receipt's barcode against the standard's own arithmetic, read back by a reader
 * written the other way round: from the widths to the letters.
 *
 * Run: pnpm code128:unit
 */
import assert from "node:assert/strict";
import { code128 } from "../../client/src/components/till-paper/code128.ts";

const symbolsOf = (widths) => {
  const line = widths.join("");
  const body = line.slice(0, -7);
  return [body.match(/.{6}/g), line.slice(-7)];
};
/** Every letter's symbol, learnt from texts of one letter: start, letter, check, stop. */
const letters = Array.from({ length: 95 }, (_, at) => String.fromCharCode(at + 32));
const symbolOf = new Map(letters.map((letter) => [symbolsOf(code128(letter))[0][1], letter]));
assert.equal(symbolOf.size, 95, "no two letters share a symbol");
for (const symbol of symbolOf.keys()) {
  const [bars, gaps] = [0, 1].map((from) =>
    [...symbol].filter((_, at) => at % 2 === from).reduce((sum, width) => sum + Number(width), 0)
  );
  assert.equal(bars + gaps, 11, `${symbol} is eleven modules`);
  assert.equal(bars % 2, 0, `${symbol}: the bars are an even count, which is how a scanner knows`);
}
for (const text of ["K7M2-1042", "K7M2-1042-A9Z", "Wikipedia"]) {
  const [symbols, stop] = symbolsOf(code128(text));
  assert.equal(symbols[0], "211214", "set B begins");
  assert.equal(stop, "2331112");
  const read = symbols.slice(1, -1).map((symbol) => symbolOf.get(symbol));
  assert.equal(read.join(""), text);
}
// The published example: «Wikipedia» in set B checks to 88, the symbol of «x».
assert.equal(symbolOf.get(symbolsOf(code128("Wikipedia"))[0].at(-1)), "x");
assert.deepEqual(code128("كاشير"), [], "a letter the code does not have draws nothing");
console.log(JSON.stringify({ suite: "code128", status: "passed" }));
