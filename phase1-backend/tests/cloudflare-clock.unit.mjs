/**
 * ق-574 — the platform's clock is Cloudflare's, and what it costs is known.
 *
 *   1. Each copy's cron keeps the pace it says (CODIQ_TICK_MINUTES), and staging's nothing between.
 *   2. A call is a tick, a look or a touch of the server: a quiet platform's database is asked at
 *      ticks alone, a platform that is used or that went wrong at every call.
 *   3. The call for the jobs is signed as the server reads it, for its own time and no other.
 *   4. The monitor outside is told the last thing known, and never «ok» from a look too old.
 *   5. The database's hours in a month without visitors, counted from the two crons: well inside
 *      the hundred Neon gives a project for nothing.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const { lastCheck, tickRequest, turnAt } = await import("../../deploy/cloudflare/src/clock.ts");
const { readTick, TICK_HEADER } = await import("../src/jobs/tick.ts");
const { buildKeys } = await import("../src/auth/keys.ts");

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const WRANGLER = "deploy/cloudflare/wrangler.jsonc";
const { config } = ts.parseConfigFileTextToJson(WRANGLER, readFileSync(WRANGLER, "utf8"));
const { staging, production } = config.env;

// ── 1 ──
/** The minutes of an hour a cron calls at. Both copies call every hour of every day. */
function minutesOf({ triggers }) {
  assert.equal(config.triggers, undefined, "each copy has its own clock");
  assert.equal(triggers.crons.length, 1);
  const [minute, ...rest] = triggers.crons[0].split(" ");
  assert.deepEqual(rest, ["*", "*", "*", "*"]);
  const step = /^\*\/(\d+)$/.exec(minute)?.[1];
  return step
    ? Array.from({ length: 60 / Number(step) }, (_, turn) => turn * Number(step))
    : minute.split(",").map(Number);
}
const paceOf = (copy) => Number(copy.vars.CODIQ_TICK_MINUTES);
for (const copy of [staging, production]) {
  const calls = minutesOf(copy);
  for (let minute = 0; minute < 60; minute += paceOf(copy))
    assert.ok(calls.includes(minute), `${copy.name} is called at :${minute}`);
}
assert.ok(minutesOf(staging).every((minute) => minute % paceOf(staging) === 0));

// ── 2 ──
const at = Date.parse("2026-12-29T10:05:00Z");
const well = { missed: 0, downSince: 0, told: false };
assert.equal(turnAt(at, 30, {}), "warm", "nobody there");
assert.equal(turnAt(at, 30, { state: well, visitedAt: at - 3 * MINUTE }), "look");
assert.equal(turnAt(at, 30, { state: well, visitedAt: at - 20 * MINUTE }), "warm");
assert.equal(turnAt(at, 30, { state: { ...well, missed: 1 } }), "look", "asked again at once");
assert.equal(turnAt(Date.parse("2026-12-29T10:30:00Z"), 30, {}), "tick");
assert.equal(turnAt(Date.parse("2026-12-29T10:30:00Z"), 60, {}), "warm");

// ── 3 ──
const SECRET = "a-root-secret-for-this-test-only-0123456789";
const clock = buildKeys(SECRET, null).clock.signing;
const now = Date.parse("2026-12-29T10:30:02Z");
const due = Date.parse("2026-12-29T10:30:00Z");
const call = await tickRequest(due, SECRET);
const header = call.headers.get(TICK_HEADER);
assert.equal(call.method, "POST");
assert.equal(readTick(header, clock, now)?.getTime(), due);
for (const [why, other, key, when] of [
  ["no header", undefined, clock, now],
  ["not a signature", `${due}.${"0".repeat(64)}`, clock, now],
  [
    "another time under the same signature",
    header.replace(String(due), String(due + 1)),
    clock,
    now,
  ],
  [
    "another key",
    header,
    buildKeys("another-secret-0123456789-0123456789", null).clock.signing,
    now,
  ],
  ["the key of sessions", header, buildKeys(SECRET, null).session.signing, now],
  ["long after", header, clock, due + 61 * MINUTE],
  ["long before", header, clock, due - 6 * MINUTE],
])
  assert.equal(readTick(other, key, when), null, why);

// ── 4 ──
const told = async (state, later) => {
  const answer = lastCheck(state, 30, due + later);
  return [answer.status, (await answer.json()).status];
};
assert.deepEqual(await told({ ...well, lookedAt: due, wrong: null }, 40 * MINUTE), [200, "ok"]);
assert.deepEqual(await told({ ...well, lookedAt: due, wrong: null }, 46 * MINUTE), [
  503,
  "unknown",
]);
assert.deepEqual(await told({ ...well, lookedAt: due, wrong: "503" }, MINUTE), [503, "down"]);
assert.deepEqual(await told(undefined, 0), [503, "unknown"]);
assert.deepEqual(await told(well, 0), [503, "unknown"], "a state kept before there was a look");

// ── 5 ──
/** Neon's smallest size, the wait before it sleeps, and what a tick's jobs take at the most. */
const CU = 0.25;
const SLEEPS_AFTER = 5;
const JOBS_TAKE = 1;
/** Production's copies of the database (ق-431): four a day, on their own. */
const COPIES = { [production.name]: 4, [staging.name]: 0 };
const COPY_TAKES = 3;

function quietMonth(copy) {
  const calls = minutesOf(copy);
  let minutes = 0;
  for (let time = due - (due % DAY); time < due - (due % DAY) + DAY; time += MINUTE) {
    if (!calls.includes((time / MINUTE) % 60)) continue;
    if (turnAt(time, paceOf(copy), { state: well }) === "tick") minutes += JOBS_TAKE + SLEEPS_AFTER;
  }
  minutes += COPIES[copy.name] * (COPY_TAKES + SLEEPS_AFTER);
  return { awake: (minutes * 30) / 60, units: ((minutes * 30) / 60) * CU };
}
const hours = { staging: quietMonth(staging), production: quietMonth(production) };
assert.deepEqual(hours, {
  staging: { awake: 72, units: 18 },
  production: { awake: 160, units: 40 },
});
// The table in the deploy document says the same numbers.
const doc = readFileSync("docs/DEPLOY_NEON_CLOUDFLARE.md", "utf8");
for (const { awake, units } of Object.values(hours))
  assert.ok(doc.includes(`${awake} ساعة | ${units} |`), `the document says ${awake} and ${units}`);

console.log(JSON.stringify({ suite: "cloudflare-clock", status: "passed", hours }));
