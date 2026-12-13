/**
 * Ideas study ك-6 — the description's line markup, parsed without HTML, and the toolbar's edits.
 *
 * Run: pnpm rich-description:test
 */
import assert from "node:assert/strict";

const { parseDescription, parseInline, applyMarkup } =
  await import("../../client/src/lib/rich-description.ts");

const plain = (parts) => parts.map((part) => part.text).join("");

// A description written before ك-6 reads as it did: one paragraph per blank-line block.
assert.deepEqual(
  parseDescription("عطر فاخر\nيدوم طويلاً\n\nصنع في فرنسا").map((block) => block.kind),
  ["paragraph", "paragraph"]
);
assert.equal(parseDescription("عطر فاخر\nيدوم طويلاً")[0].lines.length, 2, "its line breaks kept");

const blocks = parseDescription(
  "## المكوّنات\n- مسك\n- **عود** كمبودي\n• عنبر\n\n1. رشّ\n2) انتظر\nنصّ بعد القائمة"
);
assert.deepEqual(
  blocks.map((block) => block.kind),
  ["heading", "bullets", "numbers", "paragraph"]
);
assert.equal(plain(blocks[0].parts), "المكوّنات");
assert.equal(blocks[1].items.length, 3, "- and • are both bullets");
assert.deepEqual(blocks[1].items[1], [
  { text: "عود", bold: true },
  { text: " كمبودي", bold: false },
]);
assert.equal(blocks[2].items.length, 2);

// Anything HTML-looking is text, never markup.
const html = parseDescription('<img src=x onerror="alert(1)"> **<b>**');
assert.equal(html[0].lines[0][0].text, '<img src=x onerror="alert(1)"> ');
assert.deepEqual(html[0].lines[0][1], { text: "<b>", bold: true });
// An unclosed ** stays as typed; a lone "##" or "-" without text is not a heading or bullet.
assert.deepEqual(parseInline("**نصف"), [{ text: "**نصف", bold: false }]);
assert.deepEqual(
  parseDescription("##\n-").map((block) => block.kind),
  ["paragraph"]
);

// The toolbar.
assert.deepEqual(applyMarkup("مسك\nعود", 0, 7, "bullet"), {
  text: "- مسك\n- عود",
  start: 2,
  end: 11,
});
assert.equal(applyMarkup("- مسك", 2, 2, "bullet").text, "- مسك", "never doubles a prefix");
assert.equal(applyMarkup("سطر\nعنوان", 5, 5, "heading").text, "سطر\n## عنوان");
assert.deepEqual(applyMarkup("عود فاخر", 0, 3, "bold"), { text: "**عود** فاخر", start: 2, end: 5 });

console.log(JSON.stringify({ suite: "rich-description", status: "passed" }));
