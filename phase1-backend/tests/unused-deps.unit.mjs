/**
 * Video tip #11 — tools/unused-code.mjs finds what knip finds about packages.
 *
 * A tiny repository is laid out in a temporary folder and the tool reports on
 * it. The server imports:
 *   - a dependency (fine);
 *   - a devDependency, for real (a crash in production: the build keeps
 *     packages external and the image installs --prod);
 *   - a devDependency for its types only (fine: the build erases it);
 *   - a package declared nowhere (it resolves only through someone else's
 *     install);
 *   - a builtin without `node:` (fine).
 *
 * Run: pnpm unuseddeps:unit
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const tool = resolve(dirname(fileURLToPath(import.meta.url)), "../../tools/unused-code.mjs");
const root = mkdtempSync(join(tmpdir(), "unused-deps-"));
const write = (path, text) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};

try {
  write(
    "package.json",
    JSON.stringify({
      scripts: { build: "esbuild server/index.ts --bundle --packages=external" },
      dependencies: { express: "1.0.0" },
      devDependencies: { "dev-at-runtime": "1.0.0", "dev-types-only": "1.0.0" },
    })
  );
  write(
    "server/index.ts",
    [
      'import express from "express";',
      'import { helper } from "dev-at-runtime";',
      'import type { Shape } from "dev-types-only";',
      'import { pad } from "declared-nowhere/sub";',
      'import fs from "fs";',
      "export const used = [express, helper, pad, fs] as unknown as Shape;",
      "",
    ].join("\n")
  );

  const report = JSON.parse(execFileSync("node", [tool, "--report"], { cwd: root }).toString());

  assert.deepEqual(
    report.runtimeDevDependencies,
    ["dev-at-runtime"],
    "a devDependency the server loads at run time is named — the type-only one is not"
  );
  assert.deepEqual(
    report.unlistedDependencies,
    ["declared-nowhere"],
    "an import package.json does not declare is named by its package — a builtin is not"
  );
  assert.equal(report.counts.runtimeDevDependencies, 1, "and both are counted for the ratchet");
  assert.equal(report.counts.unlistedDependencies, 1);
  console.log(JSON.stringify({ suite: "unused-deps", status: "passed" }));
} finally {
  rmSync(root, { recursive: true, force: true });
}
