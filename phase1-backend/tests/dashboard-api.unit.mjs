/**
 * Review batch 13 — the dashboards' one JSON call, before nineteen copies of it are replaced.
 *
 * Batch 7 found `api()` copied into 53 screens; nineteen are character-for-character this one.
 * This holds what each copy did, so replacing them changes nothing: the session cookie goes
 * along, the body is JSON unless the caller says otherwise, the server's Arabic message is the
 * error, and a reply that is not JSON still fails in plain words.
 */
import assert from "node:assert/strict";

const { dashboardApi, dashboardFetch, apiErrorText, DashboardApiError } =
  await import("../../client/src/lib/dashboard-api.ts");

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

// a refusal that is not JSON: what happened and what to do, in words
const FAILED = "تعذّر إتمام الطلب. أعد المحاولة.";
reply(502, undefined);
await assert.rejects(dashboardApi("/api/x"), { message: FAILED });

// dashboardFetch: no content type of its own (a FormData upload sets one)
reply(200, { ok: true });
await dashboardFetch("/api/upload", { method: "POST", body: "form" });
assert.equal(calls.at(-1).init.headers, undefined);
reply(500, undefined);
await assert.rejects(dashboardFetch("/api/upload"), { message: FAILED });

// D-52: the error the seventeen screen copies threw — the status, the server's code and the rest
// of its error object — so a screen can tell «not allowed» from «not found» without its own copy.
reply(409, { error: { code: "PRODUCT_HAS_ORDERS", message: "للمنتج طلبات.", orders: 3 } });
const refused = await dashboardApi("/api/x").catch((error) => error);
assert.ok(refused instanceof DashboardApiError && refused instanceof Error);
assert.equal(refused.status, 409);
assert.equal(refused.code, "PRODUCT_HAS_ORDERS");
assert.equal(refused.message, "للمنتج طلبات.");
assert.deepEqual(refused.details, { orders: 3 });
// no code from the server: REQUEST_FAILED; a screen's own fallback when there is no message
reply(503, undefined);
const down = await dashboardApi("/api/x", undefined, "تعذر تحميل الشكاوى.").catch((e) => e);
assert.equal(down.code, "REQUEST_FAILED");
assert.equal(down.message, "تعذر تحميل الشكاوى.");
reply(503, undefined);
await assert.rejects(dashboardFetch("/api/x", undefined, "تعذر الرفع."), {
  message: "تعذر الرفع.",
});

assert.equal(apiErrorText({ error: { message: "مرفوض." } }), "مرفوض.");
assert.equal(apiErrorText(null), "تعذر إتمام العملية.");

console.log(JSON.stringify({ suite: "dashboard-api", status: "passed" }));
