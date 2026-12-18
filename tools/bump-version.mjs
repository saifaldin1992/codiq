#!/usr/bin/env node
/**
 * ق-312 — the platform's version follows its updates by itself (Semantic Versioning, read from
 * Conventional Commit subjects, the form every commit here already has):
 *
 *   feat(…): …            → 1.4.2 → 1.5.0   a new feature
 *   fix(…): … / perf(…)   → 1.4.2 → 1.4.3   a correction
 *   feat!: … or a body line «BREAKING CHANGE:» → 2.0.0
 *   docs / test / chore / refactor / ci …       → unchanged (nothing a user sees moved)
 *
 *   node tools/bump-version.mjs <commit-message-file>   raises package.json's "version"
 *   node tools/bump-version.mjs --next <message-file>    prints the next version, changes nothing
 *
 * Run it on the message before committing; the build writes package.json's version into the
 * bundle (vite.config.ts) and the footers show it (client/src/lib/app-version.ts).
 */
import { readFileSync, writeFileSync } from "node:fs";

/** The kind of change a commit message announces: "major", "minor", "patch" or null. */
export function changeKind(message) {
  const [subject = "", ...body] = message.split("\n");
  // «type(scope)!: text» read by hand rather than by one regular expression.
  const colon = subject.indexOf(": ");
  if (colon < 1) return null;
  const prefix = subject.slice(0, colon).trim();
  const breaking = prefix.endsWith("!");
  const typed = breaking ? prefix.slice(0, -1) : prefix;
  const type = typed.includes("(") ? typed.slice(0, typed.indexOf("(")) : typed;
  if (!/^[a-z]+$/.test(type)) return null;
  if (breaking || body.some((line) => line.startsWith("BREAKING CHANGE:"))) return "major";
  if (type === "feat") return "minor";
  if (type === "fix" || type === "perf") return "patch";
  return null;
}

/** The version after a change of that kind. */
export function nextVersion(version, kind) {
  const parts = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!parts) throw new Error(`package.json version is not MAJOR.MINOR.PATCH: ${version}`);
  const [major, minor, patch] = parts.slice(1).map(Number);
  if (kind === "major") return `${major + 1}.0.0`;
  if (kind === "minor") return `${major}.${minor + 1}.0`;
  if (kind === "patch") return `${major}.${minor}.${patch + 1}`;
  return version;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dryRun = process.argv[2] === "--next";
  const file = dryRun ? process.argv[3] : process.argv[2];
  if (!file) {
    console.error("usage: node tools/bump-version.mjs [--next] <commit-message-file>");
    process.exit(2);
  }
  const pkgText = readFileSync("package.json", "utf8");
  const pkg = JSON.parse(pkgText);
  const next = nextVersion(pkg.version, changeKind(readFileSync(file, "utf8")));
  if (!dryRun && next !== pkg.version) {
    const updated = pkgText.replace(`"version": "${pkg.version}"`, `"version": "${next}"`);
    writeFileSync("package.json", updated);
  }
  console.log(next);
}
