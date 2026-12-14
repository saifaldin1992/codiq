/**
 * Ideas study ل-6 (ق-289) — identity verification is the condition for staying in the market.
 *
 *   1. The owner lists a store: its 30 days to be verified start then.
 *   2. Past them unverified, the worker pass takes it out of the market (and only the market),
 *      and the owner cannot put it back by hand.
 *   3. The merchant sends a photo of a document; the owner — and only the owner — sees it.
 *   4. The decision deletes the photo and the number (from the row AND the bucket); a refusal
 *      tells the merchant why. The trace stays: the kind, who decided, when — in the audit log.
 *   5. Approval verifies the store and brings it back to the market by itself; the pass leaves a
 *      verified store alone.
 *
 * Run: pnpm identity:test
 */
import assert from "node:assert/strict";
import { HeadObjectCommand } from "@aws-sdk/client-s3";
import { startMotoBucket, TINY_PNG } from "./helpers/moto-bucket.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `idv${Date.now().toString(36)}`;
const moto = await startMotoBucket(4601, `codiq-${testId}`);
const { merchantWithOneStore } = await import("./helpers/merchant-sign-in.mjs");
const { startTestApi } = await import("./helpers/json-app.mjs");
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "store-identity-test-secret-only-not-for-production"
);
const { hideUnverifiedStores } = await import("../src/modules/store-identity/sweep.ts");
const DAY = 24 * 60 * 60 * 1000;

async function upload(path, token, fields) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append("image", new Blob([TINY_PNG], { type: "image/png" }), "id.png");
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { origin: base, authorization: `Bearer ${token}` },
    body: form,
  });
  return { status: response.status, payload: await response.json().catch(() => null) };
}

async function ownerToken() {
  const email = `${testId}.owner@codiq.test`;
  const password = "OwnerPass123!Strong";
  await request("/auth/platform/register", {
    method: "POST",
    body: { email, password, displayName: "مالك" },
  });
  const signed = await request("/auth/platform/login", {
    method: "POST",
    body: { email, password },
  });
  assert.equal(signed.status, 200, JSON.stringify(signed.payload));
  return signed.payload.accessToken;
}

const created = [];
try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    password: "StoreIdentity!2026",
  });
  created.push(store.id);
  const owner = await ownerToken();
  const identityPath = `/merchant/stores/${store.slug}/identity`;
  const read = async () => (await request(identityPath, { token: store.token })).payload.identity;

  // ---------- 1. listed: the 30 days start ----------
  await prisma.store.update({
    where: { id: store.id },
    data: { marketStatus: "pending", marketStatusAt: new Date() },
  });
  const listed = await request(`/platform/market/stores/${store.id}/decision`, {
    method: "PUT",
    token: owner,
    body: { decision: "list" },
  });
  assert.equal(listed.status, 200, JSON.stringify(listed.payload));
  let identity = await read();
  assert.equal(identity.identityVerifiedAt, null);
  assert.equal(identity.graceDays, 30);
  const due = new Date(identity.identityDueAt).getTime();
  assert.ok(Math.abs(due - (Date.now() + 30 * DAY)) < 60_000, "due thirty days after listing");

  // ---------- 2. past the 30 days: out of the market, and not back by hand ----------
  await hideUnverifiedStores(new Date(Date.now() + 29 * DAY));
  assert.equal(
    (await prisma.store.findUniqueOrThrow({ where: { id: store.id } })).marketStatus,
    "listed",
    "still inside its 30 days"
  );
  await hideUnverifiedStores(new Date(Date.now() + 31 * DAY));
  let row = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  assert.equal(row.marketStatus, "delisted");
  assert.equal(row.marketHiddenUnverified, true);
  assert.equal(row.isActive, true, "its own site keeps working");
  await prisma.store.update({
    where: { id: store.id },
    data: { identityDueAt: new Date(Date.now() - DAY) },
  });
  const relist = await request(`/platform/market/stores/${store.id}/decision`, {
    method: "PUT",
    token: owner,
    body: { decision: "list" },
  });
  assert.equal(relist.status, 409, JSON.stringify(relist.payload));
  assert.equal(relist.payload.error.code, "STORE_IDENTITY_REQUIRED");

  // ---------- 3. the merchant sends a document; only the owner sees it ----------
  const bare = await request(identityPath, {
    method: "POST",
    token: store.token,
    body: { documentKind: "national_id" },
  });
  assert.ok([400, 415, 422].includes(bare.status), `no image: ${bare.status}`);
  let sent = await upload(identityPath, store.token, {
    documentKind: "national_id",
    documentNumber: "199012345678",
  });
  assert.equal(sent.status, 201, JSON.stringify(sent.payload));
  const first = sent.payload.request.id;
  const again = await upload(identityPath, store.token, { documentKind: "national_id" });
  assert.equal(again.status, 409);
  assert.equal(again.payload.error.code, "IDENTITY_REQUEST_PENDING");
  const queue = await request("/platform/identity?filter=pending&limit=100", { token: owner });
  assert.equal(queue.status, 200, JSON.stringify(queue.payload));
  const queued = queue.payload.requests.find((entry) => entry.id === first);
  assert.equal(queued?.documentNumber, "199012345678", "the owner reads the number");
  const documentPath = `/platform/identity/requests/${first}/document`;
  assert.equal(
    (await fetch(`${base}${documentPath}`, { headers: { authorization: `Bearer ${store.token}` } }))
      .status >= 401,
    true,
    "a merchant is not the owner"
  );
  const seen = await fetch(`${base}${documentPath}`, {
    headers: { authorization: `Bearer ${owner}` },
  });
  assert.equal(seen.status, 200);
  assert.equal(seen.headers.get("content-type"), "image/png");
  assert.equal(seen.headers.get("cache-control"), "no-store");
  const { objectKey } = await prisma.storeIdentityRequest.findUniqueOrThrow({
    where: { id: first },
  });

  // ---------- 4. refused: the document goes, the reason stays ----------
  const decide = (requestId, body) =>
    request(`/platform/identity/requests/${requestId}/decision`, {
      method: "POST",
      token: owner,
      body,
    });
  assert.equal((await decide(first, { decision: "reject" })).status, 422, "a refusal says why");
  const refused = await decide(first, { decision: "reject", note: "الصورة غير واضحة." });
  assert.equal(refused.status, 200, JSON.stringify(refused.payload));
  const decided = await prisma.storeIdentityRequest.findUniqueOrThrow({ where: { id: first } });
  assert.deepEqual(
    [decided.status, decided.objectKey, decided.documentNumber, decided.contentType],
    ["rejected", null, null, null],
    "seen, then deleted"
  );
  await assert.rejects(
    moto.s3.send(new HeadObjectCommand({ Bucket: moto.bucket, Key: objectKey })),
    "the photo is gone from the bucket too"
  );
  const gone = await fetch(`${base}${documentPath}`, {
    headers: { authorization: `Bearer ${owner}` },
  });
  assert.equal(gone.status, 404);
  identity = await read();
  assert.equal(identity.latestRequest.status, "rejected");
  assert.equal(identity.latestRequest.decisionNote, "الصورة غير واضحة.");

  // ---------- 5. approved: verified, and back in the market by itself ----------
  sent = await upload(identityPath, store.token, { documentKind: "business_certificate" });
  assert.equal(sent.status, 201, JSON.stringify(sent.payload));
  const approved = await decide(sent.payload.request.id, { decision: "approve" });
  assert.equal(approved.status, 200, JSON.stringify(approved.payload));
  row = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  assert.equal(row.marketStatus, "listed", "back in the market");
  assert.equal(row.marketHiddenUnverified, false);
  assert.equal(row.identityDocumentKind, "business_certificate");
  assert.ok(row.identityVerifiedAt && row.identityVerifiedByOwnerId);
  assert.equal(row.verifiedAt, null, "not the performance badge");
  await hideUnverifiedStores(new Date(Date.now() + 365 * DAY));
  assert.equal(
    (await prisma.store.findUniqueOrThrow({ where: { id: store.id } })).marketStatus,
    "listed",
    "a verified store is left alone"
  );
  const verified = await request("/platform/identity?filter=verified&limit=100", { token: owner });
  assert.ok(verified.payload.stores.some((entry) => entry.id === store.id));
  const late = await upload(identityPath, store.token, { documentKind: "national_id" });
  assert.equal(late.payload.error.code, "IDENTITY_ALREADY_VERIFIED");
  const audits = await prisma.platformAuditEvent.findMany({
    where: { entityId: store.id, action: "store_status_changed" },
  });
  const traced = audits.filter((event) => event.metadata.scope === "identity_verification");
  assert.deepEqual(traced.map((event) => event.metadata.decision).sort(), ["approve", "reject"]);
  assert.ok(traced.every((event) => event.actorKind === "platform_owner"));

  console.log(JSON.stringify({ suite: "store-identity", status: "passed" }));
} finally {
  // a pending request left behind would sit at the head of the owner's queue on a shared database
  await prisma.storeIdentityRequest
    .deleteMany({ where: { storeId: { in: created }, status: "pending" } })
    .catch(() => undefined);
  await prisma.store
    .updateMany({
      where: { id: { in: created } },
      data: { marketStatus: "unlisted", marketStatusAt: new Date() },
    })
    .catch(() => undefined);
  server.close();
  await prisma.$disconnect();
  moto.stop();
}
