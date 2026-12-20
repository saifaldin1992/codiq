/**
 * ق-360 — does every guard still catch what it was written to catch?
 *
 * A guard that passes proves nothing on its own: a regex that no longer matches, a directory
 * that moved, a scan that reads zero files all pass too. Each entry in tools/guard-proofs.json
 * breaks the rule its guard holds, the way a real change would: it plants a new file
 * (`plant`), or edits one line of a real one (`edit`, whose `find` must occur exactly once).
 * Then it runs the guard. The guard must FAIL, and its output must name what was planted
 * (`expect`), so a guard failing for some other reason does not count. The tree is always put
 * back, whatever happens.
 *
 *   node tools/guard-proofs.mjs              every proof
 *   node tools/guard-proofs.mjs brand:guard  only the guards named
 *
 * The guards that hold the build output (perf:guard, sw:guard) need `pnpm build` first.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const proofs = JSON.parse(readFileSync(path.join(ROOT, "tools", "guard-proofs.json"), "utf8"));
const only = process.argv.slice(2);
const chosen = only.length ? proofs.filter((p) => only.includes(p.guard)) : proofs;
if (only.length && new Set(chosen.map((p) => p.guard)).size !== only.length) {
  console.error(`unknown guard: ${only.filter((g) => !proofs.some((p) => p.guard === g))}`);
  process.exit(2);
}

/** Break the rule; return the function that puts the tree back, or a reason it could not. */
function plant(proof) {
  if (proof.plant) {
    const file = path.join(ROOT, proof.plant.file);
    if (existsSync(file)) return `${proof.plant.file} already exists`;
    const made = mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, proof.plant.text);
    return () => rmSync(made ?? file, { recursive: true });
  }
  const file = path.join(ROOT, proof.edit.file);
  const source = readFileSync(file, "utf8");
  const hits = source.split(proof.edit.find).length - 1;
  if (hits !== 1) return `\`${proof.edit.find}\` found ${hits} times in ${proof.edit.file}`;
  writeFileSync(file, source.replace(proof.edit.find, proof.edit.replace));
  return () => writeFileSync(file, source);
}

const failed = [];
for (const proof of chosen) {
  const restore = plant(proof);
  if (typeof restore === "string") {
    failed.push({ guard: proof.guard, why: proof.why, outcome: `stale: ${restore}` });
    continue;
  }
  let run;
  try {
    run = spawnSync("pnpm", ["-s", proof.guard], { cwd: ROOT, encoding: "utf8", timeout: 300_000 });
  } finally {
    restore();
  }
  const output = `${run.stdout}\n${run.stderr}`;
  const outcome =
    run.status === 0
      ? "passed with the rule broken"
      : output.includes(proof.expect)
        ? "caught"
        : `failed without naming «${proof.expect}»:\n${output.trim().slice(-600)}`;
  console.log(`${proof.guard} — ${proof.why}: ${outcome}`);
  if (outcome !== "caught") failed.push({ guard: proof.guard, why: proof.why, outcome });
}

console.log(JSON.stringify({ suite: "guard-proofs", total: chosen.length, failed }));
if (failed.length) process.exit(1);
