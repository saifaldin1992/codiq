/**
 * D-52 (phase 21-أ) — one JSON call for the dashboards. Review batch 7 found `api()` copied into
 * 53 screens, each a little different (its own error class, its own fallback, a JSON header or
 * not); a fix made in one copy reached one screen. lib/dashboard-api.ts is the one call now.
 *
 * Fails on a screen that defines its own fetch wrapper (`function xApi<T>`, `const api = async`)
 * in a file that calls fetch itself, or its own `…ApiError extends Error`, outside the three API
 * modules: the dashboards' (lib/dashboard-api.ts), the storefront's (lib/storefront-api.ts, its
 * call in lib/storefront-request.ts) and the market's (market/market-api.ts), which follow
 * different servers' rules.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("../../", import.meta.url).pathname;
const MODULES = new Set([
  "client/src/lib/dashboard-api.ts",
  "client/src/lib/storefront-api.ts",
  "client/src/lib/storefront-request.ts",
  "client/src/market/market-api.ts",
]);
const WRAPPER = /(?:function [A-Za-z]*[aA]pi<|(?:const|let) [A-Za-z]*[aA]pi = async)/;
const ERROR_CLASS = /class [A-Za-z]*ApiError extends Error/;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.tsx?$/.test(name)) yield path;
  }
}

const found = [];
for (const path of files(join(root, "client/src"))) {
  const file = relative(root, path);
  if (MODULES.has(file)) continue;
  const source = readFileSync(path, "utf8");
  // A wrapper is a copy when it does the fetch itself; one that calls dashboardApi is not.
  const fetches = /\bfetch\(/.test(source);
  source.split("\n").forEach((line, index) => {
    const copy = (fetches && WRAPPER.test(line)) || ERROR_CLASS.test(line);
    if (copy) found.push(`${file}:${index + 1}`);
  });
}
assert.deepEqual(
  found,
  [],
  `a screen defines its own API call or error; use lib/dashboard-api.ts:\n${found.join("\n")}`
);
console.log(JSON.stringify({ suite: "dashboard-api-guard", status: "passed" }));
