/**
 * ق-574 — Cloudflare's clock, the built server and its worker process, on a real database.
 *
 *   1. One call runs every job once, on a server that has only just started.
 *   2. The same call again, and to a second server, runs none of them.
 *   3. Nobody else starts the jobs, and a server without a worker says that it has none.
 *   4. Of many servers asking for one turn, one takes it; a run cut off is taken again, and one
 *      that finished is not.
 *   5. A start looks for the deleted accounts a restored copy brought back, whatever the turns say.
 *   6. With nobody there the database is asked nothing, while the server is kept up.
 *
 * Run: pnpm job-clock:test
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const bucket = await startMotoBucket(4596, "codiq-job-clock");
const { onClock } = await import("../../deploy/cloudflare/src/clock.ts");
const { dbUrl, prisma } = await testDatabase();
const { JOBS } = await import("../src/jobs/list.ts");
const { putErasureNote } = await import("../src/services/storage/erasure-notes.ts");
const { CUT_OFF_AFTER_MS, jobClaims } = await import("../src/jobs/claims.ts");

const MINUTE = 60_000;
const NAMES = [...JOBS.map((job) => job.name), "health-watch"].sort();
const SECRET = process.env.SESSION_JWT_SECRET;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const servers = [];

function serve(port, env) {
  const server = startWebServer({ port, dbUrl, env });
  servers.push(server.web);
  return server;
}

/** The first container as the Worker sees it, with what it keeps between calls. */
function containerOf(base) {
  const asked = [];
  let state;
  return {
    asked,
    primary: {
      fetch: (request) => {
        const { pathname } = new URL(request.url);
        asked.push(pathname);
        return fetch(new Request(`${base}${pathname}`, request));
      },
      lastKnown: async () => ({ state }),
      keepWatchState: async (next) => void (state = next),
    },
  };
}
const call = ({ primary }, at) =>
  onClock({ at, tickMinutes: 30, primary, secret: SECRET, mail: null });

async function finishedRuns() {
  const until = Date.now() + 60_000;
  for (;;) {
    const rows = await prisma.jobRun.findMany({ orderBy: { job: "asc" } });
    if (rows.length === NAMES.length && rows.every((row) => row.finishedAt)) return rows;
    const missing = NAMES.filter((name) => !rows.some((row) => row.job === name && row.finishedAt));
    if (Date.now() > until) throw new Error(`Not finished: ${missing.join(", ")}`);
    await sleep(200);
  }
}

try {
  await prisma.jobRun.deleteMany();
  await prisma.platformHeartbeat.deleteMany();
  const due = Math.floor(Date.now() / (30 * MINUTE)) * 30 * MINUTE;

  // ── 1 ──
  const worker = { CODIQ_NOTIFICATIONS_WORKER: undefined };
  const first = serve(3396, worker);
  await waitUntilUp(`${first.base}/api/health`);
  const one = containerOf(first.base);
  await call(one, due);
  assert.deepEqual(one.asked, ["/api/ready", "/api/jobs/tick"]);
  const ran = await finishedRuns();
  assert.deepEqual(ran.map((row) => row.job).sort(), NAMES);
  const beats = await prisma.platformHeartbeat.findMany({ orderBy: { kind: "asc" } });
  assert.deepEqual(beats.map((beat) => beat.kind).sort(), ["jobs", "watch"]);

  // ── 2 ──
  const second = serve(3397, worker);
  await waitUntilUp(`${second.base}/api/health`);
  await Promise.all([call(one, due), call(containerOf(second.base), due)]);
  await sleep(3000);
  assert.deepEqual(await finishedRuns(), ran, "nothing ran again");

  // ── 3 ──
  const knock = (base, headers) =>
    fetch(`${base}/api/jobs/tick`, {
      method: "POST",
      headers: { "x-forwarded-proto": "https", ...headers },
    });
  assert.equal((await knock(first.base, {})).status, 404);
  const forged = `${due}.${"ab".repeat(32)}`;
  assert.equal((await knock(first.base, { "x-codiq-tick": forged })).status, 404);
  const bare = serve(3398, {});
  await waitUntilUp(`${bare.base}/api/health`);
  const answers = [];
  const { primary } = containerOf(bare.base);
  await onClock({
    at: due,
    tickMinutes: 30,
    secret: SECRET,
    mail: null,
    primary: {
      ...primary,
      fetch: async (request) => {
        const answer = await primary.fetch(request);
        answers.push(answer.status);
        return answer;
      },
    },
  });
  assert.deepEqual(answers, [200, 503]);

  // ── 4 ──
  const slot = new Date(due);
  let now = new Date(due);
  const claims = jobClaims(() => now);
  const take = () => claims.take("of-this-test", slot);
  const crowd = await Promise.all(Array.from({ length: 20 }, take));
  assert.equal(crowd.filter(Boolean).length, 1, "one of twenty");
  now = new Date(due + CUT_OFF_AFTER_MS + MINUTE);
  assert.deepEqual(await Promise.all([take(), take()]).then((all) => all.sort()), [false, true]);
  await claims.finished("of-this-test", slot);
  now = new Date(due + 3 * CUT_OFF_AFTER_MS);
  assert.equal(await take(), false, "a turn that finished is over");
  assert.equal(await claims.take("of-this-test", new Date(due - 1)), false, "and so is one before");
  assert.equal(await claims.take("of-this-test", new Date(due + 1)), true);
  await prisma.jobRun.deleteMany({ where: { job: "of-this-test" } });

  // ── 5 ──
  const back = await prisma.shopper.create({
    data: {
      fullName: "رجع مع نسخة أقدم",
      phoneNormalized: `+96477${String(Date.now()).slice(-8)}`,
    },
  });
  await putErasureNote({ kind: "shopper", id: back.id });
  const restored = serve(3399, worker);
  await waitUntilUp(`${restored.base}/api/health`);
  const isErased = async () =>
    (await prisma.shopper.findUniqueOrThrow({ where: { id: back.id } })).erasedAt !== null;
  for (let turn = 0; turn < 50 && !(await isErased()); turn += 1) await sleep(200);
  assert.ok(await isErased(), "deleted again before the clock called");

  // ── 6 ──
  const lastQuestion = async () => {
    const [{ at }] = await prisma.$queryRaw`
      SELECT max(query_start) AS at FROM pg_stat_activity
       WHERE datname = current_database() AND pid <> pg_backend_pid()`;
    return at?.getTime() ?? 0;
  };
  // This process asks through connections of its own: let them go, and keep the one that looks.
  await prisma.$disconnect();
  await sleep(2000);
  const before = await lastQuestion();
  const between = due + 5 * MINUTE;
  for (let turn = 0; turn < 4; turn += 1) {
    await call(one, between);
    await sleep(5000);
  }
  assert.deepEqual(one.asked.slice(-4), Array(4).fill("/api/health"));
  assert.equal(await lastQuestion(), before, "twenty seconds without one question");

  console.log(JSON.stringify({ suite: "job-clock", status: "passed", jobs: NAMES.length }));
} finally {
  servers.forEach(killTree);
  await bucket.stop();
  await prisma.$disconnect();
}
