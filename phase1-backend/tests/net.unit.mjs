/**
 * G-03 — every request from a page ends within its time, and in Arabic: twenty seconds for a read,
 * thirty for a write, five minutes for a file on its way up. A read the page was waiting for puts
 * the connection bar up; one it can do without does not. A caller's own abort is not a failure.
 */
import assert from "node:assert/strict";
import { mock } from "node:test";

const { exchange, optional, fetchFile, ConnectionError } =
  await import("../../client/src/lib/net.ts");
const { dashboardApi, failureText } = await import("../../client/src/lib/dashboard-api.ts");
const { storefrontRequest } = await import("../../client/src/lib/storefront-request.ts");
const { marketGet } = await import("../../client/src/market/market-api.ts");
const { accountCall } = await import("../../client/src/market/market-shopper.ts");

const ENGLISH = /[A-Za-z]/;
/** A server that never answers; it settles only when the request is aborted, as `fetch` does. */
const silent = (url, init) =>
  new Promise((_, reject) => {
    init.signal.addEventListener("abort", () =>
      reject(new DOMException("The user aborted a request.", "AbortError"))
    );
  });
const dropped = async () => {
  throw new TypeError("Failed to fetch");
};

/** How the request ended, or «waiting». */
async function stateOf(request) {
  let state = "waiting";
  request.then(
    () => (state = "answered"),
    (error) => (state = error)
  );
  for (let turn = 0; turn < 3; turn += 1) await new Promise((next) => setImmediate(next));
  return state;
}

mock.timers.enable({ apis: ["setTimeout"] });
globalThis.fetch = silent;
const form = new FormData();
for (const [name, init, seconds] of [
  ["a read", {}, 20],
  ["a write", { method: "POST", body: "{}" }, 30],
  ["an upload", { method: "POST", body: form }, 300],
]) {
  const request = exchange("/api/x", init);
  await stateOf(request);
  mock.timers.tick(seconds * 1000 - 1);
  assert.equal(await stateOf(request), "waiting", `${name} has ${seconds} seconds`);
  mock.timers.tick(1);
  const ended = await stateOf(request);
  assert.ok(ended instanceof ConnectionError && ended.timedOut, `${name} ends at ${seconds} s`);
  assert.doesNotMatch(ended.message, ENGLISH, name);
}

// the headers came and the body never did: the same time holds for the whole answer
globalThis.fetch = async (url, init) => ({
  ok: true,
  status: 200,
  json: () => silent(url, init),
});
const half = exchange("/api/x");
await stateOf(half);
mock.timers.tick(20_000);
assert.ok((await stateOf(half)).timedOut, "a body that stops arriving ends too");

// a write that got no answer may have been done: its sentence says to look before repeating it
globalThis.fetch = silent;
const write = exchange("/api/x", { method: "POST" });
await stateOf(write);
mock.timers.tick(30_000);
assert.match((await stateOf(write)).message, /تأكّد قبل أن تعيدها/);
mock.timers.reset();

// a dropped connection, through each surface's own call: Arabic, never the browser's words
globalThis.fetch = dropped;
const WHY = /^لا اتصال\. تحقّق/;
const MISSING = /^لم تصل البيانات\.$/; // a page's own read: the bar over the page says why (ق-457)
for (const [name, call, words] of [
  ["dashboard read", () => dashboardApi("/api/a"), MISSING],
  ["dashboard write", () => dashboardApi("/api/a", { method: "POST" }), WHY],
  ["storefront", () => storefrontRequest("/api/b"), MISSING],
  ["market read", () => marketGet("/api/c"), MISSING],
  ["market account", () => accountCall("/api/d", { method: "POST" }), WHY],
]) {
  const error = await call().catch((failure) => failure);
  assert.match(error.message, words, name);
  assert.doesNotMatch(error.message, ENGLISH, name);
}
assert.equal(await optional("/api/x"), null, "what the page can do without is null");
await assert.rejects(fetchFile("/api/x"), { message: "لم تصل البيانات." });

// an answer that is not JSON is an answer: its status, and no payload
globalThis.fetch = async () => new Response("<html>502</html>", { status: 502 });
assert.deepEqual(await exchange("/api/x"), { ok: false, status: 502, payload: null });

// the caller's own abort passes through as it is
globalThis.fetch = silent;
const own = new AbortController();
const cancelled = exchange("/api/x", { signal: own.signal });
own.abort();
assert.equal((await stateOf(cancelled)).name, "AbortError");

// a mistake in our own code is not shown in the browser's English either
assert.doesNotMatch(failureText(new TypeError("Cannot read properties of null")), ENGLISH);
assert.equal(failureText(new Error("رابط المتجر مستخدم.")), "رابط المتجر مستخدم.");

console.log(JSON.stringify({ suite: "net-unit", status: "passed" }));
