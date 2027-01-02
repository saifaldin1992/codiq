/**
 * ق-419 — a merchant's own address opens his store and nothing else.
 *
 *   1. THE API on his domain answers his store's shopper and the public reads. Every dashboard
 *      door — the owner's, the merchant's, the staff's — the market and any other store answer 404,
 *      with a valid session in the request or without one.
 *   2. THE PAGES of his domain lead to his store: the root, a dashboard's address, another store's.
 *      The built files and the public texts open. His address under the platform's name is the same.
 *   3. A name connected to no store opens nothing. The platform's own address opens everything.
 *
 * Run: pnpm store-address:test
 */
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
process.env.CODIQ_PUBLIC_BASE_URL = "https://platform.example.test";
const testId = `addr${Date.now().toString(36)}`;
const { startTestApi } = await import("./helpers/json-app.mjs");
const { merchantWithOneStore } = await import("./helpers/merchant-sign-in.mjs");
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "store-address-test-secret-only-not-for-production"
);
const domain = `shop.${testId}.example`;

/** One request that arrives under a given name — `fetch` writes the Host header itself. */
function arrive(port, host, path, { method = "GET", token, body } = {}) {
  const headers = { host };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body)
    Object.assign(headers, { "content-type": "application/json", origin: `http://${host}` });
  return new Promise((resolve, reject) => {
    const sent = http.request({ port, host: "127.0.0.1", path, method, headers }, (response) => {
      let text = "";
      response.on("data", (chunk) => (text += chunk));
      response.on("end", () =>
        resolve({ status: response.statusCode, location: response.headers.location, text })
      );
    });
    sent.on("error", reject);
    sent.end(body ? JSON.stringify(body) : undefined);
  });
}

let pages;
try {
  const owner = await platformOwnerToken(request, testId);
  const sign = (tag, n) =>
    merchantWithOneStore(request, prisma, {
      testId,
      tag,
      phone: `+96478${String(Date.now() + n).slice(-8)}`,
      password: "StoreAddress!2026",
    });
  const A = await sign("a", 1);
  const B = await sign("b", 2);
  await prisma.store.update({ where: { id: A.id }, data: { customDomain: domain } });
  const { defaultSubdomain } = await prisma.store.findUniqueOrThrow({ where: { id: A.id } });
  const under = `${defaultSubdomain}.platform.example.test`;

  // ── 1. the API ──
  const { port } = server.address();
  const api = (host, path, init) => arrive(port, host, path, init);
  const closed = [
    ["GET", "/platform/merchants", owner],
    ["GET", "/platform/security/account", owner],
    ["POST", "/auth/platform/login", null],
    ["POST", "/auth/merchant/login", null],
    ["POST", "/auth/staff/login", null],
    ["GET", "/merchant/stores", A.token],
    ["GET", `/merchant/stores/${A.slug}/orders`, A.token],
    ["GET", "/market/me", null],
    ["GET", `/store/${B.slug}/products`, null],
    ["POST", "/public/merchants/register", null],
  ];
  for (const host of [domain, `${domain}:8443`, under]) {
    for (const [method, path, token] of closed) {
      const answer = await api(host, path, { method, token, body: method === "POST" ? {} : null });
      assert.equal(answer.status, 404, `${host} ${method} ${path} → ${answer.status}`);
      assert.match(answer.text, /PLATFORM_ADDRESS_ONLY/, path);
    }
    for (const path of ["/health", "/ready", "/public/plans", `/store/${A.slug}/products`])
      assert.equal((await api(host, path)).status, 200, `${host} ${path}`);
  }
  // A shopper who forgot his password finishes on the domain his link opened.
  const reset = await api(domain, "/auth/password/reset/inspect", {
    method: "POST",
    body: { token: "not-a-real-token" },
  });
  assert.doesNotMatch(reset.text, /PLATFORM_ADDRESS_ONLY/);

  // ── 2. the pages ──
  const { storeAddressPages } = await import("../src/http/store-address.ts");
  const site = express();
  site.use(storeAddressPages);
  site.get("*", (req, res) => res.send("opened"));
  pages = site.listen(0);
  await new Promise((resolve) => pages.once("listening", resolve));
  const page = (host, path) => arrive(pages.address().port, host, path);
  const home = `/store/${A.slug}`;
  for (const host of [domain, under]) {
    for (const path of [
      "/",
      "/platform/login",
      "/platform/dashboard/stores",
      "/merchant/login",
      "/staff/login",
      "/market",
      "/reset-password",
      "/confirm-email-change",
      `/store/${B.slug}`,
      `${home}-other`,
    ]) {
      const answer = await page(host, path);
      assert.deepEqual([answer.status, answer.location], [302, home], `${host}${path}`);
    }
    for (const path of [home, `${home}/cart`, "/assets/app.js", "/legal/terms", "/robots.txt"])
      assert.equal((await page(host, path)).text, "opened", `${host}${path}`);
    assert.equal((await page(host, "/sitemap.xml")).location, `${home}/sitemap.xml`);
  }

  // ── 3. no store's name, and the platform's own ──
  // ق-573: the Worker's own workers.dev name is no address of the platform's.
  const second = "codiq-staging.an-account.workers.dev";
  assert.equal((await page(second, "/platform/login")).status, 404);
  assert.equal((await api(second, "/platform/merchants", { token: owner })).status, 404);
  const nobody = `nobody.${testId}.example`;
  assert.equal((await page(nobody, "/")).status, 404);
  assert.equal((await page(nobody, "/platform/login")).status, 404);
  assert.equal((await api(nobody, "/platform/merchants", { token: owner })).status, 404);
  assert.equal((await api(nobody, `/store/${A.slug}/products`)).status, 404);
  for (const host of ["platform.example.test", "www.platform.example.test", "127.0.0.1:3000"]) {
    assert.equal((await page(host, "/platform/login")).text, "opened", host);
    assert.equal((await api(host, "/platform/merchants", { token: owner })).status, 200, host);
    assert.equal((await api(host, `/store/${B.slug}/products`)).status, 200, host);
  }

  console.log(JSON.stringify({ suite: "store-address", status: "passed" }));
} finally {
  pages?.close();
  server.close();
  await prisma.$disconnect();
}
