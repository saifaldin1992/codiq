/**
 * Platform review, second walk — what a screen reader says is Arabic too.
 *
 * The shared UI kit came with English labels hidden for screen readers («Previous slide»,
 * «Next slide», «Close»). The walk read them on the storefront's banner slider: an Arabic
 * reader using a screen reader heard English. Every `sr-only` text in the client is Arabic now,
 * and this keeps it so.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../../client/src/", import.meta.url).pathname;
function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith(".tsx") ? [path] : [];
  });
}

const english = [];
for (const file of files(root)) {
  const text = readFileSync(file, "utf8");
  for (const match of text.matchAll(/className="sr-only"[^>]*>\s*([^<{]+?)\s*</g)) {
    if (/[A-Za-z]{3,}/.test(match[1].replace(/Codiq/g, "")))
      english.push(`${file.slice(root.length)}: «${match[1]}»`);
  }
}
assert.deepEqual(english, [], "screen-reader labels in English");
console.log(JSON.stringify({ suite: "screen-reader-labels", status: "passed" }));
