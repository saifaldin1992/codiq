/**
 * ق-334 (24-ب) — a merchant connects his own domain and the platform does the rest.
 *
 *   1. Off until the platform owner sets the target, zone and token (503, said by name).
 *   2. Only a real name is accepted: not a number, not one label, not the platform's own host or
 *      anything under it. One domain per store. Asking reserves nothing (ق-419): a second store
 *      may ask for the same name and is given records of its own.
 *   3. Records missing → it stays «ننتظر السجلّات» and says which one; Cloudflare is not asked.
 *   4. TXT and CNAME in place → Cloudflare is asked for the hostname (HTTP validation), and the
 *      domain waits for its certificate; the store does NOT answer on it yet.
 *   5. Certificate active → the domain is live and the store answers on it (storeForHost).
 *   6. One store holds a name: another that proves it waits while the holder's proof is there, and
 *      takes it when the holder's proof has left the DNS.
 *   7. A live name is read again: a resolver that does not answer decides nothing; a missing record
 *      is mailed once with the record to put back, its return ends it, a week without it lets the
 *      name go — with a mail, and password links back on the platform's address from the first day.
 *   8. Removal deletes the Cloudflare hostname and the store stops answering on the name.
 *   9. Seven days without records → «توقّف»; the worker's sweep moves waiting domains alone.
 *  10. A plan that locks «نطاق خاصّ» refuses the connection (PLAN_FEATURE_LOCKED).
 *
 * Run: pnpm domains:test
 */
import { noDaysLeft, planChange } from "./helpers/plan-change.js";
import assert from "node:assert/strict";
import http from "node:http";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `dom${Date.now().toString(36)}`;
const TARGET = "stores.codiq-test.invalid";

// ── a fake Cloudflare for SaaS: custom hostnames by id ──
const hostnames = new Map();
const calls = [];
const cloudflareDown = { deletes: false, POST: false };
const cloudflare = http.createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    calls.push({ method: request.method, path: request.url, auth: request.headers.authorization });
    const [, id] = request.url.match(/\/custom_hostnames\/?([^/]*)$/) ?? [];
    let result = null;
    if (cloudflareDown[request.method] || (request.method === "DELETE" && cloudflareDown.deletes)) {
      response.writeHead(500, { "content-type": "application/json" });
      response.end(JSON.stringify({ success: false, errors: [{ message: "internal error" }] }));
      return;
    }
    const taken = [...hostnames.values()].map((one) => one.hostname);
    if (request.method === "POST" && taken.includes(JSON.parse(body).hostname)) {
      response.writeHead(409, { "content-type": "application/json" });
      response.end(JSON.stringify({ success: false, errors: [{ message: "duplicate" }] }));
      return;
    }
    if (request.method === "POST") {
      result = { id: `cf-${hostnames.size + 1}`, ...JSON.parse(body), status: "pending" };
      result.ssl = { ...result.ssl, status: "pending_validation" };
      hostnames.set(result.id, result);
    } else if (request.method === "GET")
      result = id.startsWith("?")
        ? [...hostnames.values()].filter((one) => id === `?hostname=${one.hostname}`)
        : (hostnames.get(id) ?? null);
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
const { storeForHost } = await import("../src/services/store-host.service.ts");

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
  const alsoAsked = await connect(b, hostA);
  assert.equal(alsoAsked.status, 201, JSON.stringify(alsoAsked.payload));
  const tokenB = alsoAsked.payload.domain.token;
  assert.notEqual(tokenB, domain.token, "each store proves the name with a value of its own");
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
  // ق-433: when the certificate provider answers with an error, the merchant reads one Arabic
  // sentence; the provider's own words stay in the server's log.
  cloudflareDown.POST = true;
  checked = await a("/check", { method: "POST" });
  cloudflareDown.POST = false;
  assert.equal(checked.payload.domain.lastProblem, "تعذّر إكمال الفحص الآن. نعيده وحدنا بعد قليل.");
  calls.length = 0;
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

  // ── 6. one holder ──
  const problemOf = async (api) => (await api("/check", { method: "POST" })).payload.domain;
  assert.match((await problemOf(b)).lastProblem, /TXT/, "B has proved nothing");
  const challenge = `_codiq-challenge.${hostA}`;
  const both = lookups.txt;
  lookups.txt = (name) =>
    name === challenge ? Promise.resolve([[domain.token], [tokenB]]) : both(name);
  const waiting = await problemOf(b);
  assert.equal(waiting.status, "pending_dns", "the holder's proof is still there");
  assert.match(waiting.lastProblem, /متجر آخر/);
  assert.equal((await storeForHost(hostA)).slug, A.slug);
  lookups.txt = both;
  const mailsTo = (store, eventType) =>
    prisma.notificationOutbox.findMany({ where: { storeId: store.id, eventType } });
  txt.set(challenge, tokenB); // the name changed hands: its DNS carries B's value alone
  assert.equal((await problemOf(b)).status, "pending_tls");
  assert.equal((await a("")).payload.domain.status, "failed", "A let it go");
  await assert.rejects(storeForHost(hostA), "nobody answers on it before B's certificate");
  assert.equal(hostnames.size, 1, "one hostname in the zone");
  const [released] = await mailsTo(A, "store.domain_released");
  assert.equal(released.payload.why, "moved");
  const [cfB] = hostnames.values();
  Object.assign(cfB, { status: "active", ssl: { ...cfB.ssl, status: "active" } });
  assert.equal((await problemOf(b)).status, "active");
  assert.equal((await storeForHost(hostA)).slug, B.slug);
  await a("", { method: "DELETE" });

  // An answer from Cloudflare that was lost: the hostname is there, and is taken up again.
  await prisma.storeDomain.update({
    where: { storeId: B.id },
    data: { status: "pending_tls", cfHostnameId: null },
  });
  await problemOf(b);
  assert.equal((await problemOf(b)).status, "active");
  assert.equal(hostnames.size, 1);

  // ── 7. a live name, read again ──
  const { requestPasswordReset } = await import("../src/services/password-reset.service.ts");
  const { openSecret } = await import("../src/auth/secret-box.ts");
  Object.assign(process.env, {
    CODIQ_PUBLIC_BASE_URL: "https://platform.example.test",
    CODIQ_RESEND_API_KEY: "re_test_not_a_key",
    CODIQ_MAIL_FROM: "Codiq <no-reply@platform.example.test>",
  });
  const shopperMail = `shopper-${testId}@example.test`;
  const signedUp = await request(`/store/${B.slug}/account/register`, {
    method: "POST",
    body: { fullName: "زبون", phone: "07801234567", email: shopperMail, password: "Shopper!2026x" },
  });
  assert.equal(signedUp.status, 201, JSON.stringify(signedUp.payload));
  const resetLink = async () => {
    await prisma.passwordResetToken.deleteMany({ where: { storeId: B.id } });
    await prisma.notificationOutbox.deleteMany({ where: { recipient: shopperMail } });
    await requestPasswordReset({ kind: "customer", storeId: B.id, email: shopperMail });
    const mail = await prisma.notificationOutbox.findFirstOrThrow({
      where: { recipient: shopperMail, eventType: "auth.password_reset" },
    });
    return openSecret("password-reset-link", mail.payload.resetUrlSealed);
  };
  assert.ok((await resetLink()).startsWith(`https://${hostA}/store/`), "on his own domain");
  const hour = 3600_000;
  const at = (hours) => new Date(Date.now() + hours * hour);
  const rowB = () => prisma.storeDomain.findUniqueOrThrow({ where: { storeId: B.id } });
  const answering = lookups.txt;
  lookups.txt = () => Promise.reject(Object.assign(new Error("SERVFAIL"), { code: "ESERVFAIL" }));
  await domainSweepJob(at(7));
  assert.equal((await rowB()).failingSince, null, "a resolver's silence decides nothing");
  lookups.txt = answering;
  txt.delete(challenge);
  await domainSweepJob(at(8));
  assert.equal((await rowB()).failingSince, null, "read an hour ago: not due yet");
  await domainSweepJob(at(14));
  assert.ok((await rowB()).failingSince, "the missing record is noticed");
  await domainSweepJob(at(21));
  const failing = await mailsTo(B, "store.domain_failing");
  assert.equal(failing.length, 1, "told once");
  assert.deepEqual(failing[0].payload.record, { type: "TXT", name: challenge, value: tokenB });
  assert.equal((await storeForHost(hostA)).slug, B.slug, "a week to put it back");
  assert.ok((await resetLink()).startsWith("https://platform.example.test/store/"));
  txt.set(challenge, tokenB);
  await domainSweepJob(at(28));
  assert.equal((await rowB()).failingSince, null, "back in place");
  // The CNAME hidden behind the merchant's own proxy: Cloudflare says the name is live, so it is.
  cname.delete(hostA);
  await domainSweepJob(at(35));
  assert.equal((await rowB()).failingSince, null);
  cfB.status = "moved";
  await domainSweepJob(at(42));
  assert.equal((await rowB()).status, "active");
  await domainSweepJob(at(42 + 7 * 24 + 1));
  assert.equal((await rowB()).status, "failed", "a week without its record");
  await assert.rejects(storeForHost(hostA));
  assert.equal(hostnames.size, 0, "the Cloudflare hostname is deleted");
  assert.equal((await mailsTo(B, "store.domain_released"))[0].payload.why, "records");
  await b("", { method: "DELETE" });

  // ── 8. removal ──
  // ق-347: Cloudflare refusing the delete keeps the domain — forgetting it here would leave its
  // hostname in the zone, and nobody could connect that name again.
  const again = await connect(a, hostA);
  txt.set(challenge, again.payload.domain.token);
  cname.set(hostA, TARGET);
  await problemOf(a);
  const [cfA] = hostnames.values();
  Object.assign(cfA, { status: "active", ssl: { ...cfA.ssl, status: "active" } });
  assert.equal((await problemOf(a)).status, "active");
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

  // ── 9. a week without records ──
  await prisma.storeDomain.updateMany({
    where: { hostname: hostA },
    data: { createdAt: new Date(Date.now() - 8 * 24 * 3600_000) },
  });
  checked = await b("/check", { method: "POST" });
  assert.equal(checked.payload.domain.status, "failed");
  assert.equal((await b("/check", { method: "POST" })).payload.domain.status, "failed");

  // ── 10. a plan that locks the switch ──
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
  await noDaysLeft(prisma, merchantId);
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
