/**
 * ق-334 (24-ب) — a merchant connects his own domain and the platform does the rest.
 *
 *   1. Off until the platform owner sets the target, zone and token (503, said by name).
 *   2. Only a real name is accepted: not a number, not one label, not the platform's own host or
 *      anything under it. One domain per store; a name another store holds is refused.
 *   3. Records missing → it stays «ننتظر السجلّات» and says which one; Cloudflare is not asked.
 *   4. TXT and CNAME in place → Cloudflare is asked for the hostname (HTTP validation), and the
 *      domain waits for its certificate; the store does NOT answer on it yet.
 *   5. Certificate active → the domain is live and the store answers on it (storeForHost).
 *   6. Removal deletes the Cloudflare hostname and the store stops answering on the name.
 *   7. Seven days without records → «توقّف»; the worker's sweep moves waiting domains alone.
 *   8. A plan that locks «نطاق خاصّ» refuses the connection (PLAN_FEATURE_LOCKED).
 *
 * Run: pnpm domains:test
 */
import { planChange } from "./helpers/plan-change.js";
import assert from "node:assert/strict";
import http from "node:http";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `dom${Date.now().toString(36)}`;
const TARGET = "stores.codiq-test.invalid";

// ── a fake Cloudflare for SaaS: custom hostnames by id ──
const hostnames = new Map();
const calls = [];
const cloudflareDown = { deletes: false };
const cloudflare = http.createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    calls.push({ method: request.method, path: request.url, auth: request.headers.authorization });
    const [, id] = request.url.match(/\/custom_hostnames\/?([^/]*)$/) ?? [];
    let result = null;
    if (request.method === "DELETE" && cloudflareDown.deletes) {
      response.writeHead(500, { "content-type": "application/json" });
      response.end(JSON.stringify({ success: false, errors: [{ message: "internal error" }] }));
      return;
    }
    if (request.method === "POST") {
      result = { id: `cf-${hostnames.size + 1}`, ...JSON.parse(body), status: "pending" };
      result.ssl = { ...result.ssl, status: "pending_validation" };
      hostnames.set(result.id, result);
    } else if (request.method === "GET") result = hostnames.get(id) ?? null;
    else if (request.method === "DELETE") hostnames.delete(id);
    response.writeHead(result || request.method === "DELETE" ? 200 : 404, {
      "content-type": "application/json",
    });
    response.end(
      JSON.stringify({ success: Boolean(result) || request.method === "DELETE", result })
    );
  });
});
await new Promise((resolve) => cloudflare.listen(0, "127.0.0.1", resolve));

const { merchantWithOneStore } = await import("./helpers/merchant-sign-in.mjs");
const { startTestApi } = await import("./helpers/json-app.mjs");
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "store-domains-test-secret-only-not-for-production"
);
const { lookups } = await import("../src/modules/store-domains/dns.ts");
const { domainSweepJob } = await import("../src/modules/store-domains/service.ts");
const { storeForHost } = await import("../src/services/registration.service.ts");

// ── public DNS, as the test says it is ──
const txt = new Map();
const cname = new Map();
const missing = () => Promise.reject(Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" }));
lookups.txt = (name) => (txt.has(name) ? Promise.resolve([[txt.get(name)]]) : missing());
lookups.cname = (name) => (cname.has(name) ? Promise.resolve([cname.get(name)]) : missing());

const hostA = `shop.${testId}.example`;
const planCodes = [];
try {
  const sign = (tag, n) =>
    merchantWithOneStore(request, prisma, {
      testId,
      tag,
      phone: `+96478${String(Date.now() + n).slice(-8)}`,
      password: "StoreDomains!2026",
    });
  const A = await sign("a", 1);
  const B = await sign("b", 2);
  const as =
    (store) =>
    (path, init = {}) =>
      request(`/merchant/stores/${store.slug}/domain${path}`, { token: store.token, ...init });
  const a = as(A);
  const b = as(B);
  const connect = (api, hostname) => api("", { method: "POST", body: { hostname } });

  // ── 1. off until configured ──
  const off = await connect(a, hostA);
  assert.equal(off.status, 503, JSON.stringify(off.payload));
  assert.equal(off.payload.error.code, "DOMAINS_NOT_CONFIGURED");
  assert.equal((await a("")).payload.configured, false);
  Object.assign(process.env, {
    CODIQ_CUSTOM_DOMAIN_TARGET: TARGET,
    CODIQ_CF_SAAS_ZONE_ID: "zone-test",
    CODIQ_CF_SAAS_API_TOKEN: "token-test",
    CODIQ_CF_API_BASE: `http://127.0.0.1:${cloudflare.address().port}`,
  });

  // ── 2. what may be connected ──
  for (const raw of ["203.0.113.9", "localhost", "bad_name.example", TARGET, `x.${TARGET}`]) {
    const refused = await connect(a, raw);
    assert.equal(refused.status, 422, `${raw} → ${JSON.stringify(refused.payload)}`);
    assert.equal(refused.payload.error.code, "DOMAIN_INVALID");
  }
  const made = await connect(a, `HTTPS://${hostA.toUpperCase()}/`);
  assert.equal(made.status, 201, JSON.stringify(made.payload));
  const { domain, records } = made.payload;
  assert.equal(domain.hostname, hostA);
  assert.equal(domain.status, "pending_dns");
  assert.match(domain.token, /^codiq-verify=[A-Za-z0-9_-]{24}$/);
  assert.deepEqual(records, [
    { type: "TXT", name: `_codiq-challenge.${hostA}`, value: domain.token },
    { type: "CNAME", name: hostA, value: TARGET },
  ]);
  assert.equal((await connect(a, `www.${testId}.example`)).payload.error.code, "DOMAIN_EXISTS");
  const taken = await connect(b, hostA);
  assert.equal(taken.status, 409);
  assert.equal(taken.payload.error.code, "DOMAIN_TAKEN");
  const foreign = await request(`/merchant/stores/${A.slug}/domain`, { token: B.token });
  assert.notEqual(foreign.status, 200, "another merchant cannot read it");

  // ── 3. records missing ──
  let checked = await a("/check", { method: "POST" });
  assert.equal(checked.status, 200, JSON.stringify(checked.payload));
  assert.equal(checked.payload.domain.status, "pending_dns");
  assert.match(checked.payload.domain.lastProblem, /TXT/);
  txt.set(`_codiq-challenge.${hostA}`, domain.token);
  checked = await a("/check", { method: "POST" });
  assert.match(checked.payload.domain.lastProblem, new RegExp(`CNAME.*${TARGET}`));
  assert.equal(calls.length, 0, "Cloudflare is not asked before both records are in place");

  // ── 4. both in place → Cloudflare is asked; the store does not answer yet ──
  cname.set(hostA, `${TARGET}.`);
  checked = await a("/check", { method: "POST" });
  assert.equal(checked.payload.domain.status, "pending_tls");
  assert.deepEqual(calls.at(0), {
    method: "POST",
    path: "/zones/zone-test/custom_hostnames",
    auth: "Bearer token-test",
  });
  const [cf] = hostnames.values();
  assert.equal(cf.hostname, hostA);
  assert.deepEqual(cf.ssl, { method: "http", type: "dv", status: "pending_validation" });
  await assert.rejects(storeForHost(hostA), "not before the certificate");
  checked = await a("/check", { method: "POST" });
  assert.equal(checked.payload.domain.status, "pending_tls");

  // ── 5. certificate active → live, found by host ──
  cf.status = "active";
  cf.ssl.status = "active";
  const swept = await domainSweepJob();
  assert.ok(swept.checked >= 1, "the worker moves waiting domains by itself");
  const live = await a("");
  assert.equal(live.payload.domain.status, "active");
  assert.deepEqual(live.payload.records, [
    { type: "TXT", name: `_codiq-challenge.${hostA}`, value: domain.token },
    { type: "CNAME", name: hostA, value: TARGET },
  ]);
  const found = await storeForHost(hostA);
  assert.equal(found.slug, A.slug);
  assert.equal(found.matchedBy, "custom_domain");

  // ── 6. removal ──
  // ق-347: Cloudflare refusing the delete keeps the domain — forgetting it here would leave its
  // hostname in the zone, and nobody could connect that name again.
  cloudflareDown.deletes = true;
  const refused = await a("", { method: "DELETE" });
  cloudflareDown.deletes = false;
  assert.equal(refused.status, 502, JSON.stringify(refused.payload));
  assert.equal(refused.payload.error.code, "DOMAIN_PROVIDER_UNAVAILABLE");
  assert.equal(hostnames.size, 1, "the Cloudflare hostname is still there");
  assert.equal((await storeForHost(hostA)).slug, A.slug, "…and so is the domain");
  const removed = await a("", { method: "DELETE" });
  assert.equal(removed.status, 200, JSON.stringify(removed.payload));
  assert.equal(removed.payload.domain, null);
  assert.equal(hostnames.size, 0, "the Cloudflare hostname is deleted");
  await assert.rejects(storeForHost(hostA));
  assert.equal((await connect(b, hostA)).status, 201, "a freed name can be taken");

  // ── 7. a week without records ──
  await prisma.storeDomain.updateMany({
    where: { hostname: hostA },
    data: { createdAt: new Date(Date.now() - 8 * 24 * 3600_000) },
  });
  checked = await b("/check", { method: "POST" });
  assert.equal(checked.payload.domain.status, "failed");
  assert.equal((await b("/check", { method: "POST" })).payload.domain.status, "failed");

  // ── 8. a plan that locks the switch ──
  const owner = await platformOwnerToken(request, testId);
  const code = `${testId}-locked`;
  const plan = await request("/platform/plans", {
    method: "POST",
    token: owner,
    body: {
      code,
      name: "خطة بلا نطاق",
      limits: {
        max_stores: 5,
        max_products: 100,
        max_staff: 10,
        max_monthly_orders: 100,
        max_image_storage_mb: 100,
        custom_domain: 0,
      },
    },
  });
  assert.equal(plan.status, 201, JSON.stringify(plan.payload));
  planCodes.push(code);
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: A.id } });
  const moved = await request(`/platform/merchants/${merchantId}/subscription`, {
    method: "PUT",
    token: owner,
    body: await planChange(prisma, merchantId, { planCode: code, paymentReceived: true }),
  });
  assert.equal(moved.status, 200, JSON.stringify(moved.payload));
  const locked = await connect(a, `shop2.${testId}.example`);
  assert.equal(locked.status, 403, JSON.stringify(locked.payload));
  assert.equal(locked.payload.error.code, "PLAN_FEATURE_LOCKED");

  console.log(JSON.stringify({ suite: "store-domains", status: "passed" }));
} finally {
  await prisma.storeDomain
    .deleteMany({ where: { hostname: { contains: testId } } })
    .catch(() => undefined);
  await prisma.merchantSubscription
    .deleteMany({ where: { plan: { code: { in: planCodes } } } })
    .catch(() => {});
  await prisma.plan.deleteMany({ where: { code: { in: planCodes } } }).catch(() => {});
  server.close();
  cloudflare.close();
  await prisma.$disconnect();
}
