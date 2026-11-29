/**
 * Review batch 15 — plain HTTP in production: redirected to the same host, or refused.
 *
 * `httpsOnly` is on only where the deployment is production behind TLS, so no suite running
 * on a developer's machine ever took its paths. They decide what a shopper on a merchant's
 * own domain sees on http://: a GET goes to the SAME host over https (never the platform's,
 * which would break the merchant's domain), a write is refused (426) rather than redirected
 * (a redirected POST loses its body), and the health probes are never redirected at all.
 */
import assert from "node:assert/strict";

const { httpsOnly, httpsEnforcementEnabled } = await import("../src/http/https-only.ts");
const PRODUCTION = { NODE_ENV: "production", CODIQ_PUBLIC_BASE_URL: "https://codiq.example" };

function run(environment, request) {
  const seen = { next: false, headers: {} };
  const response = {
    setHeader(name, value) {
      seen.headers[name] = value;
      return response;
    },
    redirect(status, url) {
      Object.assign(seen, { status, url });
    },
    status(status) {
      seen.status = status;
      return response;
    },
    json(body) {
      seen.body = body;
    },
  };
  httpsOnly(environment)(
    {
      method: "GET",
      path: "/",
      originalUrl: "/",
      secure: false,
      hostname: "shop.example",
      ...request,
    },
    response,
    () => (seen.next = true)
  );
  return seen;
}

// on only in production behind TLS, and it can be switched off
assert.equal(httpsEnforcementEnabled(PRODUCTION), true);
assert.equal(httpsEnforcementEnabled({ ...PRODUCTION, CODIQ_ENFORCE_HTTPS: "false" }), false);
assert.equal(httpsEnforcementEnabled({ ...PRODUCTION, NODE_ENV: "development" }), false);
assert.equal(
  httpsEnforcementEnabled({ NODE_ENV: "production", CODIQ_PUBLIC_BASE_URL: "http://x" }),
  false
);
assert.equal(run({ NODE_ENV: "development" }, {}).next, true, "off: everything passes");

// a GET over http: the same host, over https, and not cached for anyone else
const get = run(PRODUCTION, { originalUrl: "/s/products?page=2" });
assert.deepEqual([get.status, get.url], [301, "https://shop.example/s/products?page=2"]);
assert.equal(get.headers["cache-control"], "no-store");
assert.equal(run(PRODUCTION, { method: "HEAD" }).status, 301);

// a write over http is refused, not redirected
const post = run(PRODUCTION, { method: "POST", path: "/api/x" });
assert.equal(post.status, 426);
assert.equal(post.body.error.code, "HTTPS_REQUIRED");
assert.equal(post.next, false);

// already secure, or a health probe: through
assert.equal(run(PRODUCTION, { secure: true }).next, true);
for (const path of ["/health", "/ready", "/api/health", "/api/ready"])
  assert.equal(run(PRODUCTION, { path }).next, true, `${path} is never redirected`);

console.log(JSON.stringify({ suite: "https-only", status: "passed" }));
