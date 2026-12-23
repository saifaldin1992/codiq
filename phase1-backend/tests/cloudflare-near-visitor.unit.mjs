/**
 * ق-430 — a picture goes through the server once: the next visitor in the same place is answered
 * from the copy kept near him. And nothing that belongs to one visitor, or can change at its
 * address, is ever kept.
 *
 * Run: pnpm cloudflare:near
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { nearVisitor } = await import("../../deploy/cloudflare/src/near-visitor.ts");

const IMMUTABLE = "public, max-age=31536000, immutable";
const PICTURE = "https://shop.example.com/api/store/shop/products/p/images/i?v=card";

/** The Cache API as Cloudflare documents it: GET only, the whole URL is the key. */
function edge() {
  const kept = new Map();
  return {
    kept,
    match: async (request) => kept.get(request.url)?.clone(),
    put: async (request, response) => {
      assert.equal(request.method, "GET", "the Cache API refuses to keep anything else");
      assert.equal(response.headers.get("set-cookie"), null);
      kept.set(request.url, response);
    },
  };
}

/** One visitor's request; `answer` makes the server's response. Counts how often it is asked. */
function place() {
  const store = edge();
  let asked = 0;
  const waiting = [];
  return {
    store,
    asked: () => asked,
    visit: async (url, answer, init) => {
      const response = await nearVisitor(
        new Request(url, init),
        store,
        async () => {
          asked += 1;
          return answer();
        },
        (work) => waiting.push(work)
      );
      const body = Buffer.from(await response.arrayBuffer());
      await Promise.all(waiting.splice(0));
      return { status: response.status, headers: response.headers, body };
    },
  };
}
const answer =
  (headers, body = "bytes", status = 200) =>
  () =>
    new Response(body, { status, headers });

// 1. The same picture twice: the server is asked once, and both visitors get the same answer.
{
  const here = place();
  const picture = answer({
    "cache-control": IMMUTABLE,
    "content-type": "image/webp",
    etag: 'W/"1"',
    "x-request-id": "first-visitor",
  });
  const first = await here.visit(PICTURE, picture);
  const second = await here.visit(PICTURE, picture);
  assert.equal(here.asked(), 1, "the second visitor does not reach the server");
  assert.deepEqual(second.body, first.body);
  assert.equal(second.status, 200);
  for (const name of ["cache-control", "content-type", "etag"])
    assert.equal(second.headers.get(name), first.headers.get(name), name);
  assert.equal(second.headers.get("x-codiq-browser-cache"), null, "nothing of ours leaks out");
  assert.equal(second.headers.get("x-request-id"), null, "the first visitor's number is his own");
  const [copy] = here.store.kept.values();
  assert.equal(
    copy.headers.get("cache-control"),
    "public, max-age=86400",
    "a picture taken down is gone from here within a day"
  );
}

// 2. Another store, or another size, is another picture.
{
  const here = place();
  const picture = answer({ "cache-control": IMMUTABLE });
  await here.visit(PICTURE, picture);
  await here.visit(PICTURE.replace("shop.example", "other.example"), picture);
  await here.visit(PICTURE.replace("card", "thumb"), picture);
  assert.equal(here.asked(), 3);
}

// 3. What is never kept.
const never = {
  "a page": answer({ "cache-control": "no-cache" }),
  "an answer that names no rule": answer({}),
  "a private file": answer({ "cache-control": "private, max-age=31536000, immutable" }),
  "a private answer": answer({ "cache-control": "private, no-store" }),
  "an answer that will change": answer({ "cache-control": "public, max-age=60" }),
  "an answer that sets a cookie": answer({ "cache-control": IMMUTABLE, "set-cookie": "a=1" }),
  "an answer that differs by visitor": answer({ "cache-control": IMMUTABLE, vary: "Cookie" }),
  "a refusal": answer({ "cache-control": IMMUTABLE }, "gone", 404),
};
for (const [what, response] of Object.entries(never)) {
  const here = place();
  await here.visit(PICTURE, response);
  await here.visit(PICTURE, response);
  assert.equal(here.asked(), 2, `${what} always comes from the server`);
  assert.equal(here.store.kept.size, 0, `${what} is not kept`);
}
{
  const here = place();
  const piece = answer({ "cache-control": IMMUTABLE }, "by", 206);
  await here.visit(PICTURE, piece, { headers: { range: "bytes=0-1" } });
  await here.visit(PICTURE, answer({ "cache-control": IMMUTABLE }), {
    headers: { range: "bytes=0-1" },
  });
  assert.equal(here.store.kept.size, 0, "a piece of a file is not the file");
  await here.visit(PICTURE, answer({ "cache-control": IMMUTABLE }), { method: "POST", body: "x" });
  assert.equal(here.store.kept.size, 0, "only what is read");
}
// …and the compressed site files, which the edge itself hands out in any encoding, are.
{
  const here = place();
  const script = answer({ "cache-control": IMMUTABLE, vary: "Accept-Encoding" });
  await here.visit("https://example.com/assets/index-a1b2.js", script);
  await here.visit("https://example.com/assets/index-a1b2.js", script);
  assert.equal(here.asked(), 1);
}

// 4. A cache that fails is an empty one.
{
  let asked = 0;
  const broken = {
    match: async () => Promise.reject(new Error("edge")),
    put: async () => Promise.reject(new Error("edge")),
  };
  const later = [];
  const response = await nearVisitor(
    new Request(PICTURE),
    broken,
    async () => {
      asked += 1;
      return answer({ "cache-control": IMMUTABLE })();
    },
    (work) => later.push(work)
  );
  await Promise.all(later);
  assert.deepEqual([response.status, asked, await response.text()], [200, 1, "bytes"]);
}

// 5. The Worker answers visitors through it.
const worker = readFileSync(
  new URL("../../deploy/cloudflare/src/index.ts", import.meta.url),
  "utf8"
);
assert.match(worker, /return nearVisitor\(request, caches\.default, fromServer,/);

console.log(JSON.stringify({ suite: "cloudflare-near-visitor", status: "passed" }));
