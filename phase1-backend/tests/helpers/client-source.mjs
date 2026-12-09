/**
 * The client's code lines, for guards that forbid a pattern in code but let a comment name it:
 * every .ts/.tsx line under client/src, with `//` tails and `/*` and `*` comment lines left out.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const CLIENT_SRC = fileURLToPath(new URL("../../../client/src", import.meta.url));

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.(tsx|ts)$/.test(entry)) out.push(full);
  }
  return out;
}

/** «file:line: text» for each code line matching `pattern`. */
export function clientCodeMatches(pattern) {
  const found = [];
  for (const file of walk(CLIENT_SRC)) {
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, index) => {
        const code = line.replace(/\/\/.*$/, "");
        if (/^\s*(\*|\/\*)/.test(code)) return;
        if (pattern.test(code))
          found.push(`${path.relative(CLIENT_SRC, file)}:${index + 1}: ${line.trim()}`);
      });
  }
  return found;
}
