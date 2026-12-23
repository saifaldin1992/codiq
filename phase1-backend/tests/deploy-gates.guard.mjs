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
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const WORKFLOWS = ".github/workflows/";
const read = (name) => readFileSync(WORKFLOWS + name, "utf8");
const deploy = read("deploy.yml");
const backup = read("backup.yml");
const triggers = deploy.split("\non:\n")[1]?.split(/\n(?=\S)/)[0] ?? "";
const names = [...triggers.matchAll(/^ {2}([a-z_]+):/gm)].map((match) => match[1]);

assert.deepEqual(names, ["workflow_dispatch"], "a deploy starts by the owner's press alone");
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

console.log(JSON.stringify({ suite: "deploy-gates", status: "passed" }));
