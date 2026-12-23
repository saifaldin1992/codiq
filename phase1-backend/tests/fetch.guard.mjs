/**
 * G-06 — a page talks to the server through `client/src/lib` only: `net.ts` gives every request its
 * time and its Arabic sentence, and the dashboards', the storefront's and the market's calls stand
 * on it. A `fetch(` written in a screen has neither, so none is written there.
 *
 * `lib/till-queue.ts` keeps its own: the till's queue is what works without a connection (ق-142).
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../../client/src/", import.meta.url).pathname;
const ALLOWED = new Set(["lib/net.ts", "lib/till-queue.ts"]);
const CALL = /(?<![.\w])(?:window\.|globalThis\.)?fetch\(|new XMLHttpRequest|axios/;

const found = [];
for (const name of readdirSync(root, { recursive: true })) {
  if (!/\.tsx?$/.test(name) || ALLOWED.has(name)) continue;
  readFileSync(join(root, name), "utf8")
    .split("\n")
    .forEach((line, index) => {
      if (CALL.test(line)) found.push(`client/src/${name}:${index + 1}`);
    });
}
assert.deepEqual(
  found,
  [],
  "a direct request to the server; call dashboardApi, storefrontRequest, marketGet or " +
    `optional() instead:\n${found.join("\n")}`
);
console.log(JSON.stringify({ suite: "fetch-guard", status: "passed" }));
