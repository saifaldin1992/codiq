/**
 * ق-312 — the version rises by the kind of each update, and only by it.
 *
 * Run: pnpm version:test
 */
import assert from "node:assert/strict";
import { changeKind, nextVersion } from "../../tools/bump-version.mjs";

assert.equal(changeKind("feat(store): a help page"), "minor");
assert.equal(changeKind("fix(cart): rounding"), "patch");
assert.equal(changeKind("perf: one query instead of three"), "patch");
assert.equal(changeKind("feat!: new sign-in"), "major");
assert.equal(changeKind("fix: x\n\nBREAKING CHANGE: the old link stops working"), "major");
for (const quiet of ["docs: wording", "test: a case", "chore: deps", "refactor: split", "WIP"])
  assert.equal(changeKind(quiet), null, `${quiet}: nothing a user sees moved`);

assert.equal(nextVersion("1.4.2", "minor"), "1.5.0", "a feature resets the last number");
assert.equal(nextVersion("1.4.2", "patch"), "1.4.3");
assert.equal(nextVersion("1.4.2", "major"), "2.0.0");
assert.equal(nextVersion("1.4.2", null), "1.4.2");
assert.throws(() => nextVersion("1.4", "patch"), /MAJOR\.MINOR\.PATCH/);

console.log("bump-version: feat → minor, fix/perf → patch, ! → major, the rest unchanged — passed");
