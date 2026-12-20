/**
 * ق-363 — the platform's measured numbers, in one dated page: docs/BASELINES.md.
 *
 * Every number comes from the same place its guard reads it: the bundle from the build (the
 * perf guard's own report), file shape from tools/shape-baseline.json, the test times from
 * timing the runs themselves, and CI's job times from GitHub for the last green run on main.
 * The page is a snapshot — it names the commit and the day — so a later measurement has
 * something to be compared with, and a claim like «the fast set takes four minutes» has a
 * source.
 *
 *   node tools/baselines.mjs --write    measure (runs the build checks and the timed suites,
 *                                        about five minutes) and rewrite docs/BASELINES.md
 *
 * Needs `pnpm build` first, the test database, and `gh` for the CI times (skipped without it).
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
if (!process.argv.includes("--write")) {
  console.error("usage: node tools/baselines.mjs --write");
  process.exit(2);
}
const run = (command, args) => spawnSync(command, args, { cwd: ROOT, encoding: "utf8" });
const read = (file) => readFileSync(path.join(ROOT, file), "utf8");
const number = (text) => Number(text.replace(/,/g, ""));
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

function sizes() {
  const perf = run("pnpm", ["-s", "perf:guard"]);
  const out = `${perf.stdout}${perf.stderr}`;
  const pick = (re, what) => {
    const match = re.exec(out);
    if (!match) throw new Error(`perf:guard no longer reports ${what}:\n${out}`);
    return number(match[1]);
  };
  return {
    entryJs: pick(/entry JS\s+gzip: ([\d,]+) B/, "the entry JS"),
    entryCss: pick(/entry CSS gzip: ([\d,]+) B/, "the entry CSS"),
    storefront: pick(/storefront first load gzip: ([\d,]+) B/, "the storefront first load"),
  };
}

function walk(dir, test) {
  return readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const at = `${dir}/${name}`;
    if (name === "node_modules") return [];
    return statSync(path.join(ROOT, at)).isDirectory() ? walk(at, test) : test(at) ? [at] : [];
  });
}
const lines = (files) =>
  files.reduce(
    (sum, file) =>
      sum +
      read(file)
        .split("\n")
        .filter((l) => l.trim()).length,
    0
  );

function code() {
  const source = (dirs) => dirs.flatMap((dir) => walk(dir, (f) => /\.(ts|tsx)$/.test(f)));
  const tests = walk("phase1-backend/tests", (f) => /\.(mjs|ts)$/.test(f));
  const kind = (re) => tests.filter((f) => re.test(f)).length;
  return {
    server: lines(source(["phase1-backend/src", "server"])),
    client: lines(source(["client/src"])),
    shared: lines(source(["shared"])),
    tests: lines(tests),
    unit: kind(/\.unit\.mjs$/),
    integration: kind(/\.integration\./),
    browser: kind(/\.browser-acceptance\.mjs$/),
    guards: kind(/\.guard\.mjs$/),
  };
}

function timed(script) {
  const started = Date.now();
  const result = run("pnpm", ["-s", script]);
  if (result.status !== 0) throw new Error(`${script} failed — measure on a green tree`);
  return ((Date.now() - started) / 60_000).toFixed(1);
}

function ci() {
  const api = (route) => JSON.parse(run("gh", ["api", route]).stdout || "null");
  const runs = api("repos/{owner}/{repo}/actions/runs?branch=main&event=push&per_page=30");
  const green = runs?.workflow_runs?.find((r) => r.name === "ci" && r.conclusion === "success");
  if (!green) return null;
  const jobs = api(`repos/{owner}/{repo}/actions/runs/${green.id}/jobs`)?.jobs ?? [];
  const minutes = (job) =>
    ((new Date(job.completed_at) - new Date(job.started_at)) / 60_000).toFixed(0);
  return { sha: green.head_sha.slice(0, 7), jobs: jobs.map((j) => [j.name, minutes(j)]) };
}

const shape = JSON.parse(read("tools/shape-baseline.json")).totals;
const bundle = sizes();
const counts = code();
const fast = timed("test:fast");
const proofs = timed("guard:proofs");
const remote = ci();
const commit = run("git", ["rev-parse", "--short", "HEAD"]).stdout.trim();
const day = new Date().toISOString().slice(0, 10);

const storefront = bundle.storefront.toLocaleString("en");
const page = `# Measured baselines

Measured on ${day} at commit \`${commit}\` by \`node tools/baselines.mjs --write\` (ق-363). A
snapshot, not a live count: compare a new measurement with it, and rewrite it with the same
command. Budgets and ratchets are the guards' business (\`docs/GUARDS_AND_RATCHETS.md\`); this
page only says where the numbers stood.

## What a visitor downloads (gzip, from the build)

| | bytes | |
| --- | ---: | --- |
| Entry script | ${bundle.entryJs.toLocaleString("en")} | ${kb(bundle.entryJs)} |
| Entry stylesheet | ${bundle.entryCss.toLocaleString("en")} | ${kb(bundle.entryCss)} |
| A store page's first load, beyond the entry | ${storefront} | ${kb(bundle.storefront)} |

## How long the tests take

| | minutes |
| --- | ---: |
| The fast set (\`pnpm test:fast\`), this machine | ${fast} |
| Every guard's proof (\`pnpm guard:proofs\`), this machine | ${proofs} |
${
  remote
    ? remote.jobs
        .map(([name, minutes]) => `| CI on main (\`${remote.sha}\`): ${name} | ${minutes} |`)
        .join("\n")
    : "| CI on main | not measured (no gh) |"
}

## How big the code is (non-blank lines)

| | lines |
| --- | ---: |
| Server (\`phase1-backend/src\`, \`server\`) | ${counts.server.toLocaleString("en")} |
| Client (\`client/src\`) | ${counts.client.toLocaleString("en")} |
| Shared (\`shared\`) | ${counts.shared.toLocaleString("en")} |
| Tests (\`phase1-backend/tests\`) | ${counts.tests.toLocaleString("en")} |

Test files: ${counts.unit} unit, ${counts.integration} integration, ${counts.browser} browser,
${counts.guards} guards.

## The shape debt (\`tools/shape-baseline.json\`)

| | count |
| --- | ---: |
| Files over their size limit | ${shape.oversizeFiles} |
| Functions over 60 lines | ${shape.longFunctions} |
| Lines over 100 characters | ${shape.longLines} |
`;
writeFileSync(path.join(ROOT, "docs", "BASELINES.md"), page);
run("npx", ["prettier", "--write", "docs/BASELINES.md"]);
console.log(JSON.stringify({ suite: "baselines", commit, bundle, counts, fast, proofs, remote }));
