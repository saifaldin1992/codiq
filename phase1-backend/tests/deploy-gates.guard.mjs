/**
 * ق-257 — what may reach production, held on the workflow files themselves.
 *
 * Never reviewed for logic before the review of 2026-11-30, which found three ways past the gate:
 *   1. `workflow_run … branches: [release]` matches a run's head-branch NAME, so a pull request
 *      from a fork whose branch is called `release` passed CI and then deployed its own code with
 *      the production secrets. Only a push in this repository may trigger the deploy.
 *   2. A hand dispatch deployed whatever branch was picked, CI or not. Only `release` may.
 *   3. The secrets were copied in a step AFTER the deploy: a version went live without them, and a
 *      failure there left it so. They travel with the version (`--secrets-file`).
 * And the backup's pg_dump and a deploy's migration share one queue, so an ALTER TABLE never waits
 * behind the dump's locks with every checkout queued behind it.
 *
 * ق-259 — two copies: `main` deploys STAGING, `release` deploys PRODUCTION, and nothing else does.
 * Production is reached only from `release`, with the production environment, the production
 * Worker and the backup's queue; every other branch name falls to staging, never the reverse.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const deploy = readFileSync(".github/workflows/deploy.yml", "utf8");
const backup = readFileSync(".github/workflows/backup.yml", "utf8");
const gate = /\n {4}if: >-\n([\s\S]*?)\n {4}runs-on:/.exec(deploy)?.[1] ?? "";

assert.match(
  gate,
  /workflow_run\.event == 'push'/,
  "only a push triggers the deploy, never a pull request"
);
assert.match(
  gate,
  /workflow_run\.head_repository\.full_name == github\.repository/,
  "only this repository's own branch, never a fork's of the same name"
);
assert.match(
  gate,
  /workflow_dispatch' &&\s+\(github\.ref == 'refs\/heads\/release' \|\| github\.ref == 'refs\/heads\/main'\)/,
  "a hand dispatch deploys release or main, never another branch"
);
assert.match(
  gate,
  /head_branch == 'release' \|\| github\.event\.workflow_run\.head_branch == 'main'\)/,
  "CI on any other branch deploys nothing"
);
const TARGET = "(github.event.workflow_run.head_branch || github.ref_name) == 'release'";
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
assert.match(deploy, /RELEASE: \$\{\{ github\.event\.workflow_run\.head_sha \|\| github\.sha \}\}/);
assert.match(
  backup,
  /\nconcurrency:\n\s+group: production-database\n/,
  "production deploys and backups share one queue"
);

console.log(JSON.stringify({ suite: "deploy-gates", status: "passed" }));
