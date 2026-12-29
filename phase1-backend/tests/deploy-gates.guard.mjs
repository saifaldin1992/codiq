/**
 * ق-257 — what may reach production, held on the workflow files themselves.
 *
 *   1. A deploy starts by the owner's press alone (ق-450): `workflow_dispatch` is the only
 *      trigger, so no push, pull request, schedule or other workflow starts one.
 *   2. The press deploys `release` or `main` and no other branch, and only a commit `ci` passed on.
 *   3. The secrets travel with the version (`--secrets-file`), never in a step after the deploy.
 * And the backup's pg_dump and a deploy's migration share one queue, so an ALTER TABLE never waits
 * behind the dump's locks with every checkout queued behind it.
 *
 * ق-259 — two copies: `main` deploys STAGING, `release` deploys PRODUCTION, and nothing else does.
 * Production is reached only from `release`, with the production environment, the production
 * Worker and the backup's queue; every other branch name falls to staging, never the reverse.
 *
 * ق-571 — the database, in a public log: a job that is given its address hides its names first,
 * and the server's own role is tried on the migrated database before a version goes live.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { parse } from "yaml";

const WORKFLOWS = ".github/workflows/";
const read = (name) => readFileSync(WORKFLOWS + name, "utf8");
const deploy = read("deploy.yml");
const backup = read("backup.yml");
/** What starts a workflow. */
const startsBy = (file) => {
  const triggers = file.split("\non:\n")[1]?.split(/\n(?=\S)/)[0] ?? "";
  return [...triggers.matchAll(/^ {2}([a-z_]+):/gm)].map((match) => match[1]);
};

assert.deepEqual(startsBy(deploy), ["workflow_dispatch"], "a deploy starts by the press alone");
assert.doesNotMatch(deploy, /github\.event\.workflow_run/, "nothing is read from another run");
for (const name of readdirSync(WORKFLOWS).filter((file) => file !== "deploy.yml"))
  assert.doesNotMatch(
    read(name).replace(/^\s*#.*$/gm, ""),
    /wrangler deploy|uses:.*deploy\.yml|workflow run deploy|deploy\.yml\/dispatches/,
    `${name} deploys nothing and starts no deploy`
  );
assert.match(
  deploy,
  /\n {4}if: github\.ref == 'refs\/heads\/release' \|\| github\.ref == 'refs\/heads\/main'\n/,
  "a press deploys release or main, never another branch"
);
assert.match(
  deploy,
  /head_sha=\$GITHUB_SHA&event=push&status=success[\s\S]*exit 1[\s\S]*actions\/checkout/,
  "only a commit ci passed on is deployed"
);
const TARGET = "github.ref_name == 'release'";
for (const [what, line] of [
  ["environment", `environment: \${{ ${TARGET} && 'production' || 'staging' }}`],
  ["Worker", `WORKER: \${{ ${TARGET} && 'codiq' || 'codiq-staging' }}`],
  ["queue", `group: \${{ ${TARGET} && 'production-database' || 'staging-database' }}`],
])
  assert.ok(deploy.includes(line), `production's ${what} is reached from release alone`);
assert.match(deploy, /wrangler deploy --name "\$WORKER"/, "the Worker deployed is the target's");
assert.match(
  deploy,
  /wrangler deploy --name "\$WORKER" --secrets-file/,
  "the secrets travel with the version"
);
assert.doesNotMatch(
  deploy,
  /wrangler secret bulk/,
  "no second step that puts a version live without them"
);
assert.match(deploy, /RELEASE: \$\{\{ github\.sha \}\}/);
assert.match(
  backup,
  /\nconcurrency:\n\s+group: production-database\n/,
  "production deploys and backups share one queue"
);

// ق-554: the made-up merchants are written to staging, by a press, and to nothing else.
const filling = read("staging-data.yml");
assert.deepEqual(startsBy(filling), ["workflow_dispatch"], "staging is filled by the press alone");
assert.deepEqual(
  [...filling.matchAll(/^ +(?:environment|group): (.*)$/gm)].map((match) => match[1]).sort(),
  ["staging", "staging-database"],
  "the filling reads staging's secrets and waits in staging's queue"
);
for (const name of readdirSync(WORKFLOWS).filter((file) => file !== "staging-data.yml"))
  assert.doesNotMatch(read(name), /run: pnpm staging:seed(?!:)/, `${name} fills no database`);

// ق-571: whoever is given the database's address hides it before running a command of ours.
const given = (step) => JSON.stringify(step).match(/secrets\.CODIQ_DB_URL_[A-Z]+/g) ?? [];
let hidden = 0;
for (const name of readdirSync(WORKFLOWS)) {
  const source = read(name);
  assert.doesNotMatch(source, /vars\.[A-Z_]*(DATABASE|DB_URL)/, `${name}: a variable is printed`);
  for (const [job, { steps = [] }] of Object.entries(parse(source).jobs)) {
    const users = steps.filter((step) => given(step).length && /pnpm|psql|pg_/.test(step.run));
    if (!users.length) continue;
    const [first, ...rest] = users;
    assert.equal(first.run, "pnpm -s deploy:mask", `${name} (${job}) hides the names first`);
    for (const step of rest)
      for (const secret of given(step))
        assert.ok(given(first).includes(secret), `${name} (${job}): ${secret} is hidden too`);
    hidden += 1;
  }
}
assert.equal(hidden, 3, "a deploy, a backup and the filling of staging");
const runs = parse(deploy).jobs.deploy.steps.map((step) => step.run ?? "");
const at = (command) => runs.findIndex((run) => run.includes(command));
assert.ok(at("deploy:database-url") > -1 && at("deploy:database-url") < at("phase1:db:migrate"));
assert.ok(at("phase1:db:migrate") < at("deploy:check-role"), "tried on the migrated database");
assert.ok(at("deploy:check-role") < at("wrangler deploy"), "…before a version goes live");
// The names before ق-571 are read by nothing: only the ledger and the archive still say them.
const before = ["SUPABASE", "DB", "URL"].join("_");
const elsewhere = [":!docs/history", ":!docs/DECISIONS_LEDGER.md"];
const said = spawnSync("git", ["grep", "-lF", before, "--", ".", ...elsewhere]);
assert.equal(said.status, 1, `one name for each address, in every file: ${said.stdout}`);

console.log(JSON.stringify({ suite: "deploy-gates", status: "passed" }));
