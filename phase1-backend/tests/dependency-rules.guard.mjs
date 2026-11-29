/**
 * Review batch 14 — who may import whom.
 *
 * The code keeps a shape that is easy to break by one convenient import and hard to restore
 * after: the client and the server are two programs; the shared folder belongs to neither; the
 * services sit below the routes and below the modules that mount on top of them; and a module
 * reaches another only through the files at its top (`cart.service.ts`), never into its
 * folders (`cart/rules.ts`) and never through its mounting (`index.ts`, `routes.ts`). All of it
 * held when this guard was written (2026-11-29, 0 violations); this keeps it holding.
 *
 * To change a rule, change it here with the reason — and say so in docs/CODE_MAP.md.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
// `import x from "…"`, `export … from "…"`, `import("…")`, and a bare `import "…"` (a
// dependency too, for its side effects).
const SPECIFIER =
  /(?:import|export)[^'"]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|^\s*import\s*["']([^"']+)["']/gm;

function* sources(dir) {
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const relative = `${dir}/${entry.name}`;
    if (entry.isDirectory()) yield* sources(relative);
    else if (/\.(ts|tsx)$/.test(entry.name)) yield relative;
  }
}

/** Where an import points, as a repository path — or null for a package. */
function target(from, specifier) {
  if (specifier.startsWith("."))
    return path.posix.normalize(path.posix.join(path.posix.dirname(from), specifier));
  if (specifier.startsWith("@/")) return `client/src/${specifier.slice(2)}`;
  if (specifier.startsWith("@shared/")) return `shared/${specifier.slice(8)}`;
  return null;
}

const MODULE = /^phase1-backend\/src\/modules\/([^/]+)\/(.+)$/;
const RULES = [
  [
    "the client never imports the server",
    (f, t) => f.startsWith("client/") && /^(phase1-backend|server)\//.test(t),
  ],
  [
    "the server never imports the client",
    (f, t) => !f.startsWith("client/") && t.startsWith("client/"),
  ],
  [
    "shared/ belongs to neither program",
    (f, t) => f.startsWith("shared/") && /^(client|phase1-backend|server)\//.test(t),
  ],
  [
    "a service never imports a route or the app",
    (f, t) =>
      f.startsWith("phase1-backend/src/services/") &&
      /^phase1-backend\/src\/http\/(routes\/|app)/.test(t),
  ],
  [
    "a service never imports a module (modules mount on top of the services)",
    (f, t) =>
      f.startsWith("phase1-backend/src/services/") && t.startsWith("phase1-backend/src/modules/"),
  ],
  [
    "a module reaches another only through its top-level files, not its folders or its mounting",
    (f, t) => {
      const [from, to] = [MODULE.exec(f), MODULE.exec(t)];
      if (!from || !to || from[1] === to[1]) return false;
      return to[2].includes("/") || /^(index|routes)(\.[jt]s)?$/.test(to[2]);
    },
  ],
];

const broken = [];
let imports = 0;
for (const root of ["client/src", "phase1-backend/src", "shared", "server"]) {
  if (!fs.existsSync(path.join(ROOT, root))) continue;
  for (const file of sources(root)) {
    for (const match of fs.readFileSync(path.join(ROOT, file), "utf8").matchAll(SPECIFIER)) {
      const to = target(file, match[1] ?? match[2] ?? match[3]);
      if (!to) continue;
      imports += 1;
      for (const [rule, breaks] of RULES)
        if (breaks(file, to)) broken.push(`${rule}: ${file} → ${to}`);
    }
  }
}
assert.ok(imports > 1000, `the guard reads the imports (found ${imports})`);
assert.deepEqual(broken, [], `Imports that break the dependency rules:\n  ${broken.join("\n  ")}`);

console.log(
  JSON.stringify({ suite: "dependency-rules", status: "passed", imports, rules: RULES.length })
);
