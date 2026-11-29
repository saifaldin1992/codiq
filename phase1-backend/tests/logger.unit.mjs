/**
 * Review batch 15 — the structured logger's defences, each one taken.
 *
 * One JSON line per event, on stdout, is the whole contract — and the branches that keep it
 * under strain had no test: a line too big to keep is replaced by a small one that says so;
 * a field whose getter throws costs its detail, never the line or the request; a sink that is
 * gone (a closed pipe) is not an error; a stranger's newline cannot forge a second line; a
 * secret-named key is redacted; nesting stops at a depth; and below the threshold nothing is
 * built at all.
 */
import assert from "node:assert/strict";

process.env.CODIQ_LOG_LEVEL = "info";
const { logger, setLogSink } = await import("../src/logging/logger.ts");

const lines = [];
const restore = setLogSink((line) => lines.push(line));
const last = () => JSON.parse(lines.at(-1));

// below the threshold: nothing is written, and the cheap check says so
logger.debug("quiet");
assert.equal(lines.length, 0);
assert.equal(logger.isLevelEnabled("debug"), false);
assert.equal(logger.isLevelEnabled("warn"), true);

// one line, its level and message; a newline cannot start a second line
logger.warn('first\n{"level":"error","message":"forged"}', { storeSlug: "s" });
assert.equal(lines.length, 1);
assert.equal(lines[0].split("\n").length, 1, "one physical line");
assert.equal(last().level, "warn");
assert.equal(last().ctx.storeSlug, "s");

// a secret-named key is redacted; an Error is serialized; nesting stops
logger.error("failed", {
  password: "hunter2",
  err: new TypeError("bad input"),
  deep: { a: { b: { c: { d: { e: 1 } } } } },
});
assert.equal(last().ctx.password, "[redacted]");
assert.equal(last().ctx.err.name, "TypeError");
assert.match(JSON.stringify(last().ctx.deep), /\[depth\]/);

// too big to keep: replaced by a small line that says how much was dropped
const many = Object.fromEntries(
  Array.from({ length: 40 }, (_, i) => [`field${i}`, "x".repeat(500)])
);
logger.info("huge", many);
assert.equal(last().ctx.oversized, true);
assert.ok(last().ctx.droppedBytes > 8192);

// a field that cannot be read costs its detail, not the line
const hostile = {};
Object.defineProperty(hostile, "boom", {
  enumerable: true,
  get() {
    throw new Error("getter");
  },
});
const before = lines.length;
logger.info("still written", { hostile });
assert.equal(lines.length, before + 1);
assert.equal(last().message, "still written");

// a sink that is gone is not the caller's problem
setLogSink(() => {
  throw new Error("EPIPE");
});
assert.doesNotThrow(() => logger.error("nowhere to go"));
restore();

console.log(JSON.stringify({ suite: "logger", status: "passed" }));
