/**
 * Review batch 7, ت-٤ — a screen that reads a paged list reads past its first page.
 *
 * Phase 20-2 gave every growing list on the server a cursor (`{ …, nextCursor }`), and the
 * screens were not all taught to follow it. Found in batch 7, each stopping at page one with
 * nothing to say so: the owner's subscriptions (merchant 51 could not be put on a plan), the
 * merchant's review moderation, his reels, the market product pickers for a deal or a reel,
 * the owner's reel queue, pending deals and prize shipments, the notification log — and the
 * catalog's first hundred products, from which «الجرد» also built its low-stock alerts.
 *
 * The test: every client file that calls a GET the API document marks as a paged list follows
 * the cursor — it reads `nextCursor` itself, or uses client/src/lib/paged-list.ts (a «load
 * more», a reload that keeps the pages shown, or every page for a picker), or renders the
 * market's «عرض المزيد» (client/src/market/components/MoreButton.tsx). A file that reads
 * page one on purpose says so in `INTENTIONAL_FIRST_PAGE`, with why. Per file, not per call:
 * a file that pages one list and forgets another is the known blind spot.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const CLIENT = path.join(ROOT, "client", "src");
const document = JSON.parse(fs.readFileSync(path.join(ROOT, "docs", "openapi.json"), "utf8"));

/** Files that ask for page one deliberately, and why. */
const INTENTIONAL_FIRST_PAGE = new Map([
  [
    "client/src/pages/CustomerMessagesPage.tsx",
    "a customer has one conversation with a store (ق-262): the list is asked whether it exists",
  ],
  [
    "client/src/components/NotificationCenter.tsx",
    "«سجل آخر الإشعارات» — the screen promises the latest 25, not the history",
  ],
  [
    "client/src/components/PlatformMarketWheelPanel.tsx",
    "one shopper's spins for support: the screen says these are the last fifty",
  ],
  [
    "client/src/components/market-content/CollectionsTab.tsx",
    "the product picker shows the top ten matches of what the owner typed",
  ],
  [
    "client/src/components/market-content/MallsTab.tsx",
    "the store picker shows the top ten matches of what the owner typed",
  ],
  [
    "client/src/components/order-workspace/product-filter.tsx",
    "ع-2's product filter shows the top eight catalog matches of what the merchant typed",
  ],
  [
    "client/src/market/components/MessageButtons.tsx",
    "the header's «الرسائل» reads the unread count beside page one, and lists no conversation",
  ],
]);

const paged = Object.entries(document.paths)
  .filter(([route, item]) => item.get && !route.startsWith("/v1/"))
  .filter(([, item]) => /nextCursor|ListEnvelope|ListCursor/.test(JSON.stringify(item.get)))
  .map(([route]) => ({
    route,
    segments: route.split("/"),
  }));
assert.ok(paged.length > 40, `the document names the paged lists (found ${paged.length})`);

const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (full !== path.join(CLIENT, "components", "ui")) walk(full);
    } else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
  }
})(CLIENT);

/**
 * Every top-level template literal in the file, with where it starts. A scanner, not a regex:
 * a `${…}` may hold a template of its own, and a regex pairs those backticks wrongly.
 */
function templates(source) {
  const found = [];
  let i = 0;
  while (i < source.length) {
    const char = source[i];
    if (char === "/" && source[i + 1] === "/") i = source.indexOf("\n", i) + 1 || source.length;
    else if (char === "/" && source[i + 1] === "*") i = source.indexOf("*/", i) + 2;
    else if (char === '"' || char === "'") {
      let j = i + 1;
      while (j < source.length && source[j] !== char && source[j] !== "\n")
        j += source[j] === "\\" ? 2 : 1;
      i = j + 1;
    } else if (char === "`") {
      const begin = i;
      let depth = 0;
      i += 1;
      while (i < source.length) {
        if (source[i] === "\\") i += 2;
        else if (depth === 0 && source[i] === "`") break;
        else if (source[i] === "$" && source[i + 1] === "{") {
          depth += 1;
          i += 2;
        } else if (depth > 0 && source[i] === "}") {
          depth -= 1;
          i += 1;
        } else if (depth > 0 && source[i] === "`") {
          i += 1;
          while (i < source.length && source[i] !== "`") i += source[i] === "\\" ? 2 : 1;
          i += 1;
        } else i += 1;
      }
      found.push({ at: begin, text: source.slice(begin + 1, i) });
      i += 1;
    } else i += 1;
  }
  return found;
}

/**
 * `const base = \`/api/…\`` (or `= x ? \`/api/…\` : null`): what a leading `${base}` stands
 * for. Two components in one file may each have a `path`, so the NEAREST one above is meant.
 */
function bases(source, literals) {
  const list = [];
  for (const literal of literals) {
    const before = source.slice(Math.max(0, literal.at - 120), literal.at);
    const name = /const (\w+)\s*=[^;=]*$/.exec(before)?.[1];
    if (name && literal.text.startsWith("/api/"))
      list.push({ name, at: literal.at, text: literal.text });
  }
  return (name, at) => list.filter((row) => row.name === name && row.at < at).pop()?.text;
}

/** A call that writes (`{ method: "POST" }` right after the path) reads no page. */
const writes = (source, end) =>
  /^,\s*\{\s*method:\s*"(?:POST|PUT|PATCH|DELETE)"/.test(source.slice(end, end + 80));

/** The `/api/…` paths the file READS: a literal handed straight to a call, query cut off. */
function calledPaths(source) {
  const literals = templates(source);
  const known = bases(source, literals);
  const out = new Set();
  for (const literal of literals) {
    if (!/[(,]\s*$/.test(source.slice(Math.max(0, literal.at - 40), literal.at))) continue;
    if (writes(source, literal.at + literal.text.length + 2)) continue;
    let text = literal.text;
    const lead = /^\$\{(\w+)\}/.exec(text);
    const stands = lead ? known(lead[1], literal.at) : undefined;
    if (lead && stands) text = stands + text.slice(lead[0].length);
    if (!text.startsWith("/api/")) continue;
    const cut = text.search(/\?|\$\{[^}]*\?/);
    out.add((cut < 0 ? text : text.slice(0, cut)).slice(4).replace(/\$\{[^}]*\}/g, "x"));
  }
  for (const match of source.matchAll(/[(,]\s*["'](\/api\/[^"'?]+)/g)) out.add(match[1].slice(4));
  return out;
}

const problems = [];
for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  const relative = path.relative(ROOT, file);
  if (INTENTIONAL_FIRST_PAGE.has(relative)) continue;
  // `DirectoryRows` draws the «تحميل المزيد» of the list it is given.
  const follows = ["nextCursor", "@/lib/paged-list", "components/MoreButton", "<DirectoryRows"];
  if (follows.some((mark) => source.includes(mark))) continue;
  for (const called of calledPaths(source)) {
    const parts = called.split("/");
    const hit = paged.find(
      (entry) =>
        entry.segments.length === parts.length &&
        entry.segments.every((segment, at) => segment.startsWith("{") || segment === parts[at])
    );
    if (hit) problems.push(`${relative} — GET ${hit.route} is paged; this screen reads page one`);
  }
}
assert.deepEqual(problems, [], `Paged lists read past page one:\n  ${problems.join("\n  ")}`);

console.log(
  JSON.stringify({
    suite: "paged-screens",
    status: "passed",
    pagedRoutes: paged.length,
    files: files.length,
  })
);
