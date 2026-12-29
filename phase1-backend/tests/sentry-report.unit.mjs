/**
 * Unit — ق-577: what a report says, and how often. The real SDK sends to a stand-in on this machine
 * and what arrived is read: the file and the line, which copy of the platform, and nothing of a
 * customer.
 *
 * Run: pnpm sentry:test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { placeOf, sentryReceiver } from "./helpers/sentry-receiver.mjs";

const sentry = await import("../src/observability/sentry.ts");
const { initSentry, flushSentry, reportServerFault, reportPageCrash } = sentry;
const { createReportLimit } = await import("../src/observability/report-limit.ts");
const { pulse } = await import("../src/observability/job-pulse.ts");
const { scrubText } = await import("../src/logging/redact.ts");
const { createJobRunner } = await import("../src/jobs/scheduler.ts");
const { logger } = await import("../src/logging/logger.ts");
logger.error = () => {};

const NAME = "أحمد عبد الله";
const ADDRESS = "الكرادة (قرب الجسر). محلة 9";
const MAIL = "ahmed@example.com";
const nothingOfHim = (text, where) => {
  for (const his of [NAME, "الكرادة", "محلة 9", MAIL])
    assert.ok(!text.includes(his), `${where} holds «${his}»: ${text}`);
};

const receiver = await sentryReceiver();
const start = (environment) => initSentry({ SENTRY_DSN: receiver.dsn, ...environment });
const fresh = () => {
  receiver.faults.length = 0;
  start({ NODE_ENV: "production", CODIQ_ENVIRONMENT: "staging" });
};
const lineOf = (words) =>
  readFileSync(import.meta.filename, "utf8")
    .split("\n")
    .findIndex((line) => line.includes(words)) + 1;
const breaks = (text) => {
  throw new Error(text); // here it broke
};
const caught = (work) => {
  try {
    return work();
  } catch (error) {
    return error;
  }
};

try {
  // ── 1. The file and the line ───────────────────────────────────────────────
  fresh();
  const request = { requestId: "r1", route: "/orders/:id", status: 500 };
  reportServerFault(
    caught(() => breaks(`Key (email)=(${MAIL}) already exists.`)),
    request
  );
  const one = await receiver.arrived(() => true);
  assert.equal(placeOf(one), `${import.meta.filename}:${lineOf("// here it broke")}`);
  assert.equal(one.environment, "staging", "which copy, though Node calls both production");
  assert.deepEqual(one.tags, { "http.status": "500", request_id: "r1", route: "/orders/:id" });
  assert.equal(one.exception.values[0].value, "Key (email)=(…) already exists.");
  nothingOfHim(JSON.stringify(one), "the report");

  // ── 2. What a database error quotes ────────────────────────────────────────
  const row = `(7f, null, ${NAME}, ${ADDRESS}, 07701234567, 2026-12-29)`;
  const call = `{\n  data: {\n    fullName: "${NAME}",\n    address: {\n      a: "${ADDRESS}"\n    }\n  }\n}`;
  const quoted = [
    [
      `new row for relation "customers" violates check constraint "x"\nDETAIL: Failing row contains ${row}.`,
      'new row for relation "customers" violates check constraint "x"\nDETAIL: Failing row contains (…).',
    ],
    [
      `detail: Some("Failing row contains ${row}."), column: None, hint: None }`,
      'detail: Some("Failing row contains (…)."), column: None, hint: None }',
    ],
    [
      `Key (store_id, address)=(7, ${ADDRESS}) conflicts with existing key`,
      "Key (store_id, address)=(…) conflicts with existing key",
    ],
    [
      `\nInvalid \`prisma.customer.create()\` invocation:\n\n${call}\n\nArgument \`store\` is missing.`,
      "\nInvalid `prisma.customer.create()` invocation (…)\n\nArgument `store` is missing.",
    ],
    [
      `\nInvalid \`prisma.x.create()\` invocation in\n/app/x.ts:3:35\n\n→ 3 await prisma.x.create(${call})\n\nWhy.`,
      "\nInvalid `prisma.x.create()` invocation (…)\n\nWhy.",
    ],
    // A text that was cut before its end shows none of the row either.
    [`Failing row contains (7f, ${NAME}, الكر`, "Failing row contains (…)."],
    [`Key (name)=(${NAME}`, "Key (name)=(…)"],
  ];
  for (const [said, left] of quoted) assert.equal(scrubText(said), left);
  const plain =
    "\nInvalid `prisma.user.create()` invocation:\n\n\nUnique constraint failed on the fields: (`email`)";
  assert.equal(scrubText(plain), plain, "what quotes nobody stays whole");

  // ── 3. How often ───────────────────────────────────────────────────────────
  const MINUTE = 60_000;
  const limit = createReportLimit();
  assert.equal(limit("a", false, 0), 0, "said at once");
  for (const minute of [1, 5, 9]) assert.equal(limit("a", false, minute * MINUTE), null);
  assert.equal(limit("b", false, MINUTE), 0, "another fault has a turn of its own");
  assert.equal(limit("a", false, 10 * MINUTE), 3, "ten minutes on, with what was kept back");
  assert.equal(limit("a", false, 20 * MINUTE), 0, "and the count begins again");
  const hour = createReportLimit();
  const many = Array.from({ length: 30 }, (_, n) => hour(`f${n}`, false, n));
  assert.equal(many.filter((said) => said !== null).length, 20, "twenty in an hour");
  assert.equal(hour("f29", false, 60 * MINUTE + 30), 1, "the next hour says what was kept back");
  const pages = createReportLimit();
  const crashes = Array.from({ length: 30 }, (_, n) => pages(`p${n}`, true, n));
  assert.equal(crashes.filter((said) => said !== null).length, 5, "visitors have a small part");
  assert.equal(pages("ours", false, 40), 0, "and the server's own faults the rest");

  fresh();
  const same = () => caught(() => breaks("the same one"));
  for (let time = 0; time < 5; time += 1) reportServerFault(same(), request);
  reportServerFault(same(), { ...request, route: "/another" });
  await flushSentry();
  await receiver.arrived((fault) => fault.tags.route === "/another");
  assert.equal(receiver.faults.length, 2, "one fault, five times: said once");

  // ── 4. A job ───────────────────────────────────────────────────────────────
  fresh();
  const runs = [];
  const claims = { take: async () => true, finished: async () => {} };
  const jobs = [
    { name: "breaks", everyMs: 0, run: async () => breaks(`for ${MAIL}`) },
    { name: "after", everyMs: 0, run: async () => runs.push("after") },
  ];
  await createJobRunner(jobs, claims, () => runs.push("ran")).tick(new Date());
  assert.deepEqual(runs, ["after", "ran"]);
  const job = await receiver.arrived((fault) => fault.tags.place === "job:breaks");
  assert.match(placeOf(job), /sentry-report\.unit\.mjs:\d+$/);
  nothingOfHim(JSON.stringify(job), "the job's report");
  const away = { take: async () => breaks("no database"), finished: async () => {} };
  await createJobRunner(jobs, away, () => runs.push("ran")).tick(new Date());
  assert.equal(runs.length, 2, "a pass that could not read the turns did not run");
  await receiver.arrived((fault) => fault.tags.place === "job:scheduler");

  // ── 5. A page that fell over ───────────────────────────────────────────────
  const at = { file: "client/src/pages/Checkout.tsx", line: 42, column: 7 };
  reportPageCrash({ surface: "store", boundary: "page", kind: "TypeError", at });
  const page = await receiver.arrived((fault) => fault.tags.place === "page");
  assert.equal(placeOf(page), "client/src/pages/Checkout.tsx:42");
  assert.equal(page.exception.values[0].type, "TypeError");
  assert.deepEqual([page.tags.surface, page.tags.boundary], ["store", "page"]);

  // ── 6. The jobs' pulse: the main copy alone ────────────────────────────────
  const pulses = async (environment) => {
    receiver.checkIns.length = 0;
    start({ NODE_ENV: "production", ...environment });
    pulse(environment);
    await flushSentry();
    return receiver.checkIns;
  };
  for (const copy of ["staging", ""])
    assert.deepEqual(await pulses({ CODIQ_ENVIRONMENT: copy, CODIQ_TICK_MINUTES: "60" }), []);
  const [beat] = await pulses({ CODIQ_ENVIRONMENT: "production", CODIQ_TICK_MINUTES: "30" });
  assert.deepEqual([beat.monitor_slug, beat.status], ["codiq-jobs", "ok"]);
  assert.equal(beat.environment, "production");
  assert.deepEqual(beat.monitor_config.schedule, { type: "interval", value: 30, unit: "minute" });
  assert.equal(beat.monitor_config.failure_issue_threshold, 2, "two in silence, then the mail");

  console.log(JSON.stringify({ suite: "sentry-report", status: "passed" }));
} finally {
  receiver.close();
}
