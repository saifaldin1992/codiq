/**
 * ق-357 — the shared JSON request sends what each suite's own copy used to send. A local server
 * echoes the headers and body it received; every option is checked against it.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { jsonRequest } from "./helpers/json-request.mjs";

const server = createServer((req, res) => {
  let raw = "";
  req.on("data", (chunk) => (raw += chunk));
  req.on("end", () => {
    if (req.url === "/empty") return res.writeHead(204).end();
    if (req.url === "/text") return res.writeHead(200).end("not json");
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ method: req.method, headers: req.headers, body: raw }));
  });
});
await new Promise((resolve) => server.listen(0, resolve));
const base = `http://127.0.0.1:${server.address().port}`;

try {
  let cleared = 0;
  const clear = async () => (cleared += 1);

  // origin: always (the default), on reads and writes
  const always = jsonRequest(base);
  assert.equal((await always("/")).payload.headers.origin, base);
  // origin: writes — none on a read, the trusted origin on a write
  const writes = jsonRequest(base, { origin: "writes", clear });
  assert.equal((await writes("/")).payload.headers.origin, undefined);
  assert.equal(cleared, 0, "a read clears nothing");
  const posted = await writes("/", { method: "POST", body: { a: 1 }, token: "t" });
  assert.equal(posted.payload.headers.origin, base);
  assert.equal(posted.payload.headers.authorization, "Bearer t");
  assert.equal(posted.payload.headers["content-type"], "application/json");
  assert.equal(posted.payload.body, '{"a":1}');
  assert.equal(cleared, 1, "a write clears first");
  // origin: never
  const never = jsonRequest(base, { origin: "never" });
  assert.equal((await never("/", { method: "POST", body: {} })).payload.headers.origin, undefined);

  // content type only with a body, or always
  assert.equal((await always("/")).payload.headers["content-type"], undefined);
  const typed = jsonRequest(base, { contentType: "always" });
  assert.equal((await typed("/")).payload.headers["content-type"], "application/json");

  // body: "truthy" sends nothing for a falsy body; "defined" sends `null`
  const truthy = jsonRequest(base, { body: "truthy" });
  assert.equal((await truthy("/", { method: "POST", body: null })).payload.body, "");
  assert.equal((await always("/", { method: "POST", body: null })).payload.body, "null");

  // extra headers pass through
  const extra = await always("/", { headers: { "idempotency-key": "k" } });
  assert.equal(extra.payload.headers["idempotency-key"], "k");

  // parse: json — 204 and unparsable are null; text — unparsable is the raw text
  assert.equal((await always("/empty")).payload, null);
  assert.equal((await always("/text")).payload, null);
  const text = jsonRequest(base, { parse: "text" });
  assert.equal((await text("/text")).payload, "not json");
  assert.equal((await text("/empty")).payload, null);
  assert.ok((await text("/")).headers.get("content-type"), "the response headers come back");

  console.log("json-request.unit: every option sends what the suites' own copies sent");
} finally {
  server.close();
}
