/**
 * ق-573 — the container is reached through Cloudflare's gate alone, and each copy by its own name.
 *
 *   1. `workers.dev` and preview addresses are off, in writing, for both copies.
 *   2. A name asked for is answered by one copy: staging's by staging, though `*.codiqos.com/*`
 *      covers it, and every other by production. Staging holds no address of production's.
 *   3. Nothing is deployed without naming the copy: the file by itself has no address, no container.
 *   4. What an environment doesn't inherit is written for both, so neither runs without a setting.
 *   5. No store can be named as a name the platform keeps under its domain.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { isReservedStoreSlug } from "../src/services/reserved-slugs.js";

const WRANGLER = "deploy/cloudflare/wrangler.jsonc";
const { config } = ts.parseConfigFileTextToJson(WRANGLER, readFileSync(WRANGLER, "utf8"));
const { staging, production } = config.env;

assert.deepEqual(Object.keys(config.env).sort(), ["production", "staging"]);
assert.deepEqual([staging.name, production.name], ["codiq-staging", "codiq"]);

// ── 1 ──
for (const [name, copy] of Object.entries({ ...config.env, "the file itself": config })) {
  assert.equal(copy.workers_dev, false, `${name}: no workers.dev address`);
  assert.equal(copy.preview_urls, false, `${name}: no preview address`);
}

// ── 2: as Cloudflare chooses — a route before a custom domain, and of the routes the most exact ──
const hostOf = ({ pattern }) => pattern.replace(/\/.*$/, "");
const covers = (route, host) =>
  hostOf(route).startsWith("*.") ? host.endsWith(hostOf(route).slice(1)) : hostOf(route) === host;
const all = Object.values(config.env).flatMap((copy) =>
  copy.routes.map((route) => ({ ...route, copy: copy.name }))
);
const answers = (host) => {
  const taken = all.filter((route) => covers(route, host));
  const routes = taken.filter((route) => !route.custom_domain);
  const exact = (route) => (hostOf(route).startsWith("*") ? 0 : 1);
  return (routes.sort((a, b) => exact(b) - exact(a))[0] ?? taken[0])?.copy ?? null;
};
for (const [host, copy] of [
  ["codiqos.com", "codiq"],
  ["www.codiqos.com", "codiq"],
  ["a-shop.codiqos.com", "codiq"],
  ["staging.codiqos.com", "codiq-staging"],
  ["codiq-staging.an-account.workers.dev", null],
])
  assert.equal(answers(host), copy, host);
for (const route of staging.routes)
  assert.equal(hostOf(route), "staging.codiqos.com", "staging holds its own name and no other");
for (const { pattern, custom_domain, zone_name } of all) {
  if (custom_domain) assert.doesNotMatch(pattern, /[*/]/, "a custom domain is a bare name");
  else assert.ok(pattern.endsWith("/*") && zone_name === "codiqos.com", `${pattern} has its zone`);
}

// ── 3 ──
for (const key of ["routes", "route", "containers", "durable_objects", "vars"])
  assert.equal(config[key], undefined, `${key} is written for each copy, not above them`);
assert.ok(![staging.name, production.name].includes(config.name));
const deploy = readFileSync(".github/workflows/deploy.yml", "utf8");
const commands = [...deploy.matchAll(/npx wrangler deploy [^\n]*/g)].map(([command]) => command);
assert.equal(commands.length, 1);
assert.match(commands[0], /^npx wrangler deploy --env "\$COPY" /);
assert.doesNotMatch(commands[0], /--name|--routes?\b|--domains?\b/);

// ── 4 ──
assert.deepEqual(Object.keys(staging).sort(), Object.keys(production).sort());
assert.deepEqual(Object.keys(staging.vars).sort(), Object.keys(production.vars).sort());
for (const copy of [staging, production]) {
  assert.equal(copy.containers.length, 1);
  assert.equal(copy.durable_objects.bindings[0].class_name, copy.containers[0].class_name);
  assert.ok(Number(copy.vars.INSTANCES) <= copy.containers[0].max_instances, copy.name);
}
assert.equal(staging.vars.INSTANCES, "1");
// ق-575: each copy tells the server which it is.
assert.equal(staging.vars.CODIQ_ENVIRONMENT, "staging");
assert.equal(production.vars.CODIQ_ENVIRONMENT, "production");

// ── 5 ──
for (const name of ["staging", "stores", "send", "www", "codiq"])
  assert.ok(isReservedStoreSlug(name), `${name} is the platform's`);

console.log(JSON.stringify({ suite: "cloudflare-addresses", status: "passed" }));
