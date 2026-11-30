/**
 * ق-252 — the Worker tells the container which scheme the visitor used.
 *
 * The app enforces https from X-Forwarded-Proto. A missing header there would answer every page
 * with a redirect to itself; a forged `http` one would refuse a real https visitor. The Worker
 * sets it from the URL the edge gave it, whatever arrived.
 */
import assert from "node:assert/strict";
const { forContainer } = await import("../../deploy/cloudflare/src/forward.ts");

const secure = forContainer(new Request("https://codiqos.com/merchant/login"));
assert.equal(secure.headers.get("x-forwarded-proto"), "https");
const forged = forContainer(
  new Request("https://shop.example.com/", { headers: { "x-forwarded-proto": "http" } })
);
assert.equal(forged.headers.get("x-forwarded-proto"), "https", "a header from outside is replaced");
const plain = forContainer(new Request("http://codiqos.com/"));
assert.equal(
  plain.headers.get("x-forwarded-proto"),
  "http",
  "plain http stays http, and is refused"
);
const body = forContainer(
  new Request("https://codiqos.com/api/x", { method: "POST", body: "{}", headers: { a: "1" } })
);
assert.deepEqual([body.method, body.headers.get("a"), await body.text()], ["POST", "1", "{}"]);

console.log(JSON.stringify({ suite: "cloudflare-forward", status: "passed" }));
