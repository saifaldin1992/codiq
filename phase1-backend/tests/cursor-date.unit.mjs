/**
 * Platform review 3 — a page cursor whose value is not a date is refused as a cursor (400), never
 * handed to the database as Invalid Date (500).
 *
 * `decodeListCursor` checks the cursor's shape only. Sixteen market lists then built a Date from
 * its value with no check; a crafted cursor answered 500. They read it through `cursorDate` now,
 * and this holds both: the helper refuses, and no list builds the Date by itself again.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

process.env.DATABASE_URL ??= "postgresql://unused@localhost:5432/unused"; // never connected
const { cursorDate, decodeListCursor } = await import("../src/services/list-page.ts");

const mint = (c) =>
  Buffer.from(
    JSON.stringify({ v: 1, k: "kind", c, i: "00000000-0000-4000-8000-000000000000" })
  ).toString("base64url");

const good = decodeListCursor("kind", mint("2026-11-29T10:00:00.000Z"));
assert.equal(cursorDate(good).toISOString(), "2026-11-29T10:00:00.000Z");
for (const crafted of ["x", "", "2026-13-45"]) {
  const cursor = decodeListCursor("kind", mint(crafted));
  assert.throws(
    () => cursorDate(cursor),
    (error) => error.status === 400 && error.code === "INVALID_CURSOR",
    `«${crafted}» is a bad cursor, not a server error`
  );
}

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : path.endsWith(".ts") ? [path] : [];
  });
const unchecked = walk("phase1-backend/src").filter(
  (path) =>
    !path.endsWith("list-page.ts") && readFileSync(path, "utf8").includes("new Date(cursor.value)")
);
assert.deepEqual(unchecked, [], "a cursor's date is read through cursorDate");

console.log(JSON.stringify({ suite: "cursor-date", status: "passed" }));
