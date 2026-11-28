/**
 * Review batch 7, ت-٨ — an order's internal notes, read oldest first in pages, while the
 * merchant adds one. The old screen appended the new note at once and the page after it
 * brought it again: twice, out of order.
 */
import assert from "node:assert/strict";

const { appendPage, addCreated } = await import("../../client/src/lib/oldest-first-list.ts");
const note = (id) => ({ id, body: `note ${id}` });
const firstPage = Array.from({ length: 50 }, (_, at) => note(`n${at + 1}`));
const mine = note("n52");
const lastPage = [note("n51"), mine];

// The old screen: `[...current, created]`, then `[...current, ...page]`.
const before = [...[...firstPage, mine], ...lastPage].map((row) => row.id);
assert.equal(before.filter((id) => id === "n52").length, 2, "the old screen shows it twice");

// Now: the note waits for its page while more is unread, and pages merge by id.
const shown = appendPage(addCreated(firstPage, mine, true), lastPage).map((row) => row.id);
assert.deepEqual(shown.slice(-3), ["n50", "n51", "n52"], "once, in its place");
assert.equal(new Set(shown).size, shown.length);
// At the end of the list a new note appears at once.
assert.deepEqual(
  addCreated([note("a")], note("b"), false).map((row) => row.id),
  ["a", "b"]
);
// A page that repeats a row already shown (it moved between reads) does not double it.
assert.deepEqual(
  appendPage([note("a")], [note("a"), note("b")]).map((row) => row.id),
  ["a", "b"]
);

console.log(JSON.stringify({ suite: "oldest-first-list", status: "passed" }));
