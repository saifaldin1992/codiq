/**
 * Video tip #3 — identical reads in flight at the same moment go to the network once.
 *
 * A dashboard mounts two panels that both ask for the store's settings; the market header and the
 * page both ask who the shopper is. Each used to send its own request for the same answer. The
 * three fetch helpers (dashboard, storefront, market) now share one in-flight promise per URL for
 * a plain GET, and only while it is in flight: the next read after it settles asks again, so
 * nothing is cached and nothing goes stale. A write, a body, or an abort signal is never shared —
 * one caller's abort must not cancel another's read, and two writes are two writes.
 */
import assert from "node:assert/strict";

const { dashboardApi } = await import("../../client/src/lib/dashboard-api.ts");
const { storefrontRequest } = await import("../../client/src/lib/storefront-api.ts");
const { marketGet } = await import("../../client/src/market/market-api.ts");

let sent = [];
let release = () => {};
/** A server that answers only when told to, so two reads are truly in flight together. */
function heldServer(status = 200, body = { ok: 1 }) {
  sent = [];
  globalThis.fetch = (url, init) => {
    sent.push({ url, method: init?.method ?? "GET" });
    return new Promise((resolve) => {
      const previous = release;
      release = () => {
        previous();
        resolve({ status, ok: status < 300, json: async () => structuredClone(body) });
      };
    });
  };
  release = () => {};
}

for (const [name, read] of [
  ["dashboard", (url, init) => dashboardApi(url, init)],
  ["storefront", (url, init) => storefrontRequest(url, init)],
  ["market", (url) => marketGet(url)],
]) {
  // two identical reads at once: one request, the same answer for both
  heldServer(200, { n: 1 });
  const both = Promise.all([read("/api/same"), read("/api/same")]);
  release();
  const [a, b] = await both;
  assert.equal(sent.length, 1, `${name}: one request for two identical reads`);
  assert.deepEqual([a, b], [{ n: 1 }, { n: 1 }]);

  // once it has settled, the next read asks again: nothing is cached
  heldServer(200, { n: 2 });
  const later = read("/api/same");
  release();
  assert.deepEqual(await later, { n: 2 });
  assert.equal(sent.length, 1, `${name}: a later read is a fresh request`);

  // different URLs are different requests
  heldServer();
  const two = Promise.all([read("/api/one"), read("/api/two")]);
  release();
  await two;
  assert.equal(sent.length, 2, `${name}: different URLs are not merged`);

  // a refusal reaches every waiting caller, and is forgotten: the retry asks again
  heldServer(503, { error: { code: "DOWN", message: "x" } });
  const failing = Promise.allSettled([read("/api/down"), read("/api/down")]);
  release();
  const results = await failing;
  assert.deepEqual(
    results.map((result) => result.status),
    ["rejected", "rejected"]
  );
  assert.equal(sent.length, 1, `${name}: one request even when it fails`);
  heldServer();
  const retry = read("/api/down");
  release();
  await retry;
  assert.equal(sent.length, 1, `${name}: the retry is sent`);
}

// writes are never shared
for (const [name, write] of [
  ["dashboard", (url) => dashboardApi(url, { method: "POST", body: "{}" })],
  ["storefront", (url) => storefrontRequest(url, { method: "POST", body: "{}" })],
]) {
  heldServer();
  const both = Promise.all([write("/api/write"), write("/api/write")]);
  release();
  await both;
  assert.equal(sent.length, 2, `${name}: two writes are two requests`);
}

// a write in between: the read after it does not join the read from before it
heldServer();
const before = dashboardApi("/api/settings");
const save = dashboardApi("/api/settings", { method: "PUT", body: "{}" });
const after = dashboardApi("/api/settings");
release();
await Promise.all([before, save, after]);
assert.deepEqual(
  sent.map((request) => request.method),
  ["GET", "PUT", "GET"],
  "the reload after a save is its own request"
);

// G-04: a read sent while a write is on its way may answer from before it; once the write has
// ended, the reload does not join that read
const waiting = [];
sent = [];
globalThis.fetch = (url, init) => {
  sent.push(init?.method ?? "GET");
  return new Promise((resolve) =>
    waiting.push(() => resolve({ status: 200, ok: true, json: async () => ({}) }))
  );
};
const saving = dashboardApi("/api/settings", { method: "PUT", body: "{}" });
const during = dashboardApi("/api/settings");
waiting[0]();
await saving;
const reload = dashboardApi("/api/settings");
assert.deepEqual(sent, ["PUT", "GET", "GET"], "the reload after a save is sent, not shared");
// …and that older read, when it answers, does not take the newer one's place away
waiting[1]();
await during;
const joined = dashboardApi("/api/settings");
assert.equal(sent.length, 3, "two reads after the save share one request");
waiting[2]();
await Promise.all([reload, joined]);

// a read with its own abort signal is never shared: aborting it must not cancel another's
heldServer();
const controller = new AbortController();
const own = Promise.all([
  marketGet("/api/signal", { signal: controller.signal }),
  marketGet("/api/signal"),
]);
release();
await own;
assert.equal(sent.length, 2, "market: a read with an abort signal goes alone");

console.log(JSON.stringify({ suite: "request-dedupe", status: "passed" }));
