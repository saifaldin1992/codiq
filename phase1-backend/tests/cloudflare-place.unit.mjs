/**
 * ق-554 — the platform runs in Western Europe: the containers by their configuration, and the
 * object each is reached through by the hint its first caller gives, which is the only one heard.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const { anyInstance, instanceOf } = await import("../../deploy/cloudflare/src/instances.ts");

const WRANGLER = "deploy/cloudflare/wrangler.jsonc";
const { config } = ts.parseConfigFileTextToJson(WRANGLER, readFileSync(WRANGLER, "utf8"));
const containers = Object.values(config.env).flatMap((copy) => copy.containers);
assert.equal(containers.length, 2, "staging's and production's");
for (const container of containers) {
  assert.deepEqual(container.constraints, { regions: ["WEUR"] }, "the containers' region");
  // ق-575: the type cannot change once the container is made, so it is written: the one that takes
  // a region and a most-instances, and replaces the image by a rollout.
  assert.equal(container.scheduling_policy, "default", "the containers' scheduling policy");
  assert.ok(container.max_instances > 0);
}

const platform = { idFromName: (name) => name, get: (id, options) => ({ id, ...options }) };
assert.deepEqual(instanceOf(platform), { id: "instance-0", locationHint: "weur" });
const seen = new Set();
for (let turn = 0; turn < 200; turn += 1) {
  const reached = anyInstance(platform, 2);
  assert.equal(reached.locationHint, "weur");
  seen.add(reached.id);
}
assert.deepEqual([...seen].sort(), ["instance-0", "instance-1"], "spread over the count, no more");

// The library's own helpers give no hint, so the Worker does not reach a container by them.
const worker = readFileSync("deploy/cloudflare/src/index.ts", "utf8");
assert.doesNotMatch(worker, /getContainer|getRandom|PLATFORM\.get/);

console.log(JSON.stringify({ suite: "cloudflare-place", status: "passed" }));
