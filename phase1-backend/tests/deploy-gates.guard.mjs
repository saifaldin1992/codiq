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
  /workflow_dispatch' && github\.ref == 'refs\/heads\/release'/,
  "a hand dispatch deploys release, never another branch"
);
assert.match(deploy, /wrangler deploy --secrets-file/, "the secrets travel with the version");
assert.doesNotMatch(
  deploy,
  /wrangler secret bulk/,
  "no second step that puts a version live without them"
);
assert.match(deploy, /RELEASE: \$\{\{ github\.event\.workflow_run\.head_sha \|\| github\.sha \}\}/);
const group = (source) => /\nconcurrency:\n\s+group: ([\w-]+)/.exec(source)?.[1];
assert.ok(group(deploy) && group(deploy) === group(backup), "deploy and backup share one queue");

console.log(JSON.stringify({ suite: "deploy-gates", status: "passed" }));
