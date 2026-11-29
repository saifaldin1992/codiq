/**
 * Review batch 13 — the dashboards' one JSON call, before nineteen copies of it are replaced.
 *
 * Batch 7 found `api()` copied into 53 screens; nineteen are character-for-character this one.
 * This holds what each copy did, so replacing them changes nothing: the session cookie goes
 * along, the body is JSON unless the caller says otherwise, the server's Arabic message is the
 * error, and a reply that is not JSON still fails with the status in plain words.
 */
import assert from "node:assert/strict";

const { dashboardApi, dashboardFetch, apiErrorText } = await import(
  "../../client/src/lib/dashboard-api.ts"
);

const calls = [];
function reply(status, body) {
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return {
      status,
      ok: status >= 200 && status < 300,
      json: async () => {
        if (body === undefined) throw new SyntaxError("not json");
        return body;
      },
    };
  };
}

// a success: the body, with the cookie and a JSON content type
reply(200, { orders: [1, 2] });
assert.deepEqual(await dashboardApi("/api/x"), { orders: [1, 2] });
assert.equal(calls.at(-1).init.credentials, "same-origin");
assert.equal(calls.at(-1).init.headers["content-type"], "application/json");

// the caller's method, body and headers go as given; its content type wins
reply(200, {});
await dashboardApi("/api/x", {
  method: "PATCH",
  body: "{}",
  headers: { "content-type": "text/plain", "x-extra": "1" },
});
assert.equal(calls.at(-1).init.method, "PATCH");
assert.equal(calls.at(-1).init.body, "{}");
assert.deepEqual(calls.at(-1).init.headers, { "content-type": "text/plain", "x-extra": "1" });

// a refusal: the server's message
reply(422, { error: { code: "X", message: "الاسم مطلوب." } });
await assert.rejects(dashboardApi("/api/x"), { message: "الاسم مطلوب." });

// a refusal that is not JSON: the status, in words
reply(502, undefined);
await assert.rejects(dashboardApi("/api/x"), { message: "فشل الطلب (502)" });

// dashboardFetch: no content type of its own (a FormData upload sets one)
reply(200, { ok: true });
await dashboardFetch("/api/upload", { method: "POST", body: "form" });
assert.equal(calls.at(-1).init.headers, undefined);
reply(500, undefined);
await assert.rejects(dashboardFetch("/api/upload"), { message: "تعذر إتمام العملية." });

assert.equal(apiErrorText({ error: { message: "مرفوض." } }), "مرفوض.");
assert.equal(apiErrorText(null), "تعذر إتمام العملية.");

console.log(JSON.stringify({ suite: "dashboard-api", status: "passed" }));
