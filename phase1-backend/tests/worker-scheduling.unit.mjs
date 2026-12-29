/**
 * Unit — ق-239, ق-574: every scheduled job in one call of the clock, and a loop that asks only when
 * there is something to ask for.
 *
 *   1. A JOB HAS ONE TURN: an hourly job runs at every hour, however long the pass before it took,
 *      and never twice in one hour. A job with no period runs at every call.
 *   2. A TURN IS TAKEN ONCE: a call that came twice, a second server and a late copy start nothing.
 *   3. ONE JOB'S FAILURE COSTS ONLY ITS OWN TURN, and it is tried again before the turn ends.
 *   4. A CALL DURING A PASS WAITS FOR ITS END; of several, the latest.
 *   5. THE OUTBOX DRAINS FAST AND THEN IS SILENT: it wakes for the message it knows of, for a word
 *      from whoever wrote one, and for a call of the clock.
 *
 * Run: pnpm workersched:test
 */
import assert from "node:assert/strict";

const { createJobRunner, slotOf } = await import("../src/jobs/scheduler.ts");
const { startOutboxWorker } = await import("../src/notifications/outbox-worker.ts");
const { setOutboxSignalSink, signalOutboxWork, isOutboxSignalMessage, OUTBOX_SIGNAL_MESSAGE } =
  await import("../src/jobs/outbox-signal.ts");

const summary = {};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const MINUTE = 60_000;
const at = (time) => new Date(`2026-12-29T${time}Z`);

/** What claims.ts keeps in the database, kept here: job → its turn, and whether it finished. */
function claimsInMemory() {
  const rows = new Map();
  return {
    async take(job, slot) {
      const row = rows.get(job);
      if (row && row.slot >= slot.getTime() && (row.finished || row.slot > slot.getTime()))
        return false;
      rows.set(job, { slot: slot.getTime(), finished: false });
      return true;
    },
    async finished(job) {
      rows.get(job).finished = true;
    },
  };
}
const counted = (name, everyMs, runs, run = async () => {}) => ({
  name,
  everyMs,
  run: async () => {
    runs[name] = (runs[name] ?? 0) + 1;
    await run();
  },
});

// ── 1 and 2 ──────────────────────────────────────────────────────────────────
{
  assert.equal(slotOf(60 * MINUTE, at("10:59:59")).toISOString(), "2026-12-29T10:00:00.000Z");
  assert.equal(slotOf(0, at("10:30:07")).toISOString(), "2026-12-29T10:30:00.000Z");

  const runs = {};
  const claims = claimsInMemory();
  const jobs = [
    counted("each", 0, runs),
    counted("hourly", 60 * MINUTE, runs),
    counted("six", 360 * MINUTE, runs),
  ];
  const server = createJobRunner(jobs, claims);
  const second = createJobRunner(jobs, claims);
  // Half-hourly calls over six hours; Cloudflare gives a call a little late, and never early.
  for (let call = 0; call < 12; call += 1) {
    const due = new Date(at("06:00:00").getTime() + call * 30 * MINUTE);
    await server.tick(due);
    await server.tick(due); // the same call, twice
    await second.tick(due); // and to another server
  }
  assert.deepEqual(runs, { each: 12, hourly: 6, six: 1 });
  await server.tick(at("08:00:00"));
  assert.deepEqual(runs, { each: 12, hourly: 6, six: 1 }, "a call long past starts nothing");
  await server.tick(at("12:00:00"));
  assert.deepEqual(runs, { each: 13, hourly: 7, six: 2 });
  summary.turns = "12 calls, each given three times: 12 / 6 / 1 runs";
}

// ── 3 ────────────────────────────────────────────────────────────────────────
{
  const runs = {};
  let broken = true;
  const server = createJobRunner(
    [
      counted("before", 60 * MINUTE, runs),
      counted("breaks", 60 * MINUTE, runs, async () => {
        if (broken) throw new Error("failed on purpose");
      }),
      counted("after", 60 * MINUTE, runs),
    ],
    claimsInMemory()
  );
  await server.tick(at("10:00:00"));
  assert.deepEqual(runs, { before: 1, breaks: 1, after: 1 }, "the jobs after it got their turn");
  broken = false;
  await server.tick(at("10:30:00"));
  assert.deepEqual(runs, { before: 1, breaks: 2, after: 1 }, "it alone is tried again");
  await server.tick(at("10:45:00"));
  assert.equal(runs.breaks, 2, "and once it finished, it waits for its next turn");

  const away = {
    take: async () => Promise.reject(new Error("no database")),
    finished: async () => {},
  };
  await createJobRunner([counted("none", 0, runs)], away).tick(at("10:00:00"));
  assert.equal(runs.none, undefined, "no turn is run that could not be taken");
  summary.failure = "one job's failure cost its own turn, and was made good inside it";
}

// ── 4 ────────────────────────────────────────────────────────────────────────
{
  const runs = {};
  let release;
  const held = new Promise((resolve) => (release = resolve));
  const server = createJobRunner([counted("slow", 0, runs, () => held)], claimsInMemory());
  const first = server.tick(at("10:00:00"));
  await sleep(10);
  void server.tick(at("10:30:00"));
  const last = server.tick(at("11:00:00"));
  await sleep(10);
  assert.equal(runs.slow, 1, "a pass is not joined by another");
  release();
  await Promise.all([first, last]);
  assert.equal(runs.slow, 2, "the latest call is answered after it, and the one between is not");
  summary.overlap = "two calls during a pass became one after it";
}

// ── 5 ────────────────────────────────────────────────────────────────────────
{
  const empty = { claimed: 0, sent: 0, retried: 0, deadLettered: 0, skipped: 0, deferred: 0 };
  let passes = 0;
  let mode = "busy";
  let due = null;
  let asked = 0;
  const worker = startOutboxWorker(null, {
    fastMs: 10,
    failedMaxMs: 80,
    fastWindowMs: 60,
    runPass: async () => {
      passes += 1;
      if (mode === "broken") throw new Error("no database");
      return mode === "busy" ? { ...empty, claimed: 1, sent: 1 } : empty;
    },
    nextDue: async () => {
      asked += 1;
      return due;
    },
  });
  const during = async (ms, act = () => {}) => {
    const before = passes;
    act();
    await sleep(ms);
    return passes - before;
  };

  assert.ok((await during(200)) >= 8, "a queue that moves is drained without a rest");
  mode = "idle";
  await sleep(60);
  asked = 0;
  assert.equal(await during(300), 0, "an empty queue is not asked again");
  assert.equal(asked, 0, "nor when the next message is due");

  // One message is waiting for its hour: one pass, then.
  due = new Date(Date.now() + 150);
  assert.equal(await during(100, worker.look), 1, "a call of the clock is one pass");
  due = null;
  assert.equal(await during(150), 1, "and the message it learned of has its own");

  assert.ok((await during(50, worker.wake)) >= 2, "a word from its writer holds the loop fast");
  await sleep(80);
  assert.equal(await during(150), 0, "for a while, and no longer");

  mode = "broken";
  const failing = await during(400, worker.look);
  assert.ok(failing >= 4 && failing <= 10, `a database that refuses is asked less (${failing})`);
  mode = "idle";
  await sleep(100);
  assert.equal(await during(150), 0);

  worker.stop();
  assert.equal(await during(60, worker.look), 0, "a stopped worker makes no pass");
  summary.outbox = "silent when empty; woken by its writer, by the clock and by what is due";
}

// ============================================================
// 6. THE SIGNAL IS BEST EFFORT AND NEVER REACHES THE CALLER.
// ============================================================
// It fires from inside the transaction that enqueues. A bookkeeping nudge that
// can fail an order is worse than no nudge at all.
{
  let called = 0;
  setOutboxSignalSink(() => {
    called += 1;
  });
  signalOutboxWork();
  assert.equal(called, 1, "a registered sink receives the signal");

  setOutboxSignalSink(() => {
    throw new Error("channel is gone");
  });
  assert.doesNotThrow(
    () => signalOutboxWork(),
    "a dead channel must never throw into the enqueueing transaction"
  );

  setOutboxSignalSink(null);
  assert.doesNotThrow(
    () => signalOutboxWork(),
    "no sink at all — tests, CI, a worker-less run — is a no-op"
  );

  assert.equal(isOutboxSignalMessage(OUTBOX_SIGNAL_MESSAGE), true);
  for (const other of ["", "codiq", { t: "codiq:outbox" }, null, undefined, 0]) {
    assert.equal(
      isOutboxSignalMessage(other),
      false,
      `«${String(other)}» is not the signal — an IPC channel is an API`
    );
  }
  summary.signal = "delivered, swallows a dead channel, no-ops with no sink, 6 impostors rejected";
}

console.log(JSON.stringify({ suite: "worker-scheduling", status: "passed", summary }, null, 2));
