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
 *   6. ق-434: a request nobody answered is closed on its thirtieth day by itself — the owner was
 *      told a week before, the document is deleted, the merchant reads why and may send again.
 *   7. ق-434: the owner, and only the owner, verifies a store he knows with no document, whether
 *      or not a request waits; the platform's log says so.
 *
 * Run: pnpm identity:test
 */
import assert from "node:assert/strict";
import { HeadObjectCommand } from "@aws-sdk/client-s3";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";
import { platformOwnerToken, supervisorToken, uploadPng } from "./helpers/platform-owner.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `idv${Date.now().toString(36)}`;
const moto = await startMotoBucket(4601, `codiq-${testId}`);
const { merchantWithOneStore } = await import("./helpers/merchant-sign-in.mjs");
const { startTestApi } = await import("./helpers/json-app.mjs");
const api = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "store-identity-test-secret-only-not-for-production"
);
const { prisma, server, base, request } = api;
const { hideUnverifiedStores } = await import("../src/modules/store-identity/sweep.ts");
const { answerInTime } = await import("../src/modules/store-identity/waiting.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");
const DAY = 24 * 60 * 60 * 1000;
const startedAt = new Date();

const created = [];
try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    password: "StoreIdentity!2026",
  });
  created.push(store.id);
  const owner = await platformOwnerToken(request, testId);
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
  let sent = await uploadPng(api, identityPath, store.token, {
    documentKind: "national_id",
    documentNumber: "199012345678",
  });
  assert.equal(sent.status, 201, JSON.stringify(sent.payload));
  const first = sent.payload.request.id;
  const again = await uploadPng(api, identityPath, store.token, { documentKind: "national_id" });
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
  sent = await uploadPng(api, identityPath, store.token, { documentKind: "business_certificate" });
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
  const late = await uploadPng(api, identityPath, store.token, { documentKind: "national_id" });
  assert.equal(late.payload.error.code, "IDENTITY_ALREADY_VERIFIED");
  const audits = await prisma.platformAuditEvent.findMany({
    where: { entityId: store.id, action: "store_status_changed" },
  });
  const traced = audits.filter((event) => event.metadata.scope === "identity_verification");
  assert.deepEqual(traced.map((event) => event.metadata.decision).sort(), ["approve", "reject"]);
  assert.ok(traced.every((event) => event.actorKind === "platform_owner"));

  // ---------- 6. nobody answered: told, then closed by itself ----------
  const other = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "b",
    phone: `+96478${String(Date.now()).slice(-8)}`,
    password: "StoreIdentity!2026",
  });
  created.push(other.id);
  const otherPath = `/merchant/stores/${other.slug}/identity`;
  const send = async () => {
    const reply = await uploadPng(api, otherPath, other.token, {
      documentKind: "national_id",
      documentNumber: "200112345678",
    });
    assert.equal(reply.status, 201, JSON.stringify(reply.payload));
    return prisma.storeIdentityRequest.findUniqueOrThrow({
      where: { id: reply.payload.request.id },
    });
  };
  const inBucket = ({ objectKey: Key }) =>
    moto.s3.send(new HeadObjectCommand({ Bucket: moto.bucket, Key })).then(
      () => true,
      () => false
    );
  const afterDays = (days) => new Date(Date.now() + days * DAY);
  const reminders = () =>
    prisma.notificationOutbox.findMany({
      where: { eventType: "identity.waiting", createdAt: { gte: startedAt } },
    });
  const waiting = await send();
  const home = async () =>
    (await request("/platform/overview", { token: owner })).payload.overview.awaiting.find(
      (entry) => entry.key === "identity_requests"
    );
  assert.ok((await home()).count >= 1, "the owner's home says one waits");
  await answerInTime(afterDays(22));
  assert.equal((await reminders()).length, 0, "not yet");
  await answerInTime(afterDays(24));
  await answerInTime(afterDays(29));
  const owners = await prisma.platformOwner.count({ where: { isActive: true } });
  const told = await reminders();
  assert.equal(told.length, owners, "each owner once");
  assert.match(renderMessage(told[0]).body, /تنتظر قرارك: [1-9]/);
  assert.equal(
    (await prisma.storeIdentityRequest.findUniqueOrThrow({ where: { id: waiting.id } })).status,
    "pending",
    "still his on the twenty-ninth day"
  );
  assert.equal(await inBucket(waiting), true);
  await answerInTime(afterDays(31));
  const closed = await prisma.storeIdentityRequest.findUniqueOrThrow({ where: { id: waiting.id } });
  assert.deepEqual(
    [closed.status, closed.objectKey, closed.documentNumber, closed.decidedByOwnerId],
    ["rejected", null, null, null]
  );
  assert.equal(await inBucket(waiting), false, "the photo is gone");
  const shown = (await request(otherPath, { token: other.token })).payload.identity.latestRequest;
  assert.match(shown.decisionNote, /لم تُراجَع الوثيقة خلال 30 يوماً/);

  // ---------- 7. he may send again; the owner verifies him without it ----------
  const second = await send();
  await prisma.store.update({
    where: { id: other.id },
    data: {
      marketStatus: "delisted",
      marketStatusAt: new Date(),
      marketListedAt: new Date(),
      marketHiddenUnverified: true,
    },
  });
  const verifyPath = `/platform/identity/stores/${other.id}/verify`;
  const supervisor = await supervisorToken(prisma, testId);
  for (const token of [other.token, supervisor]) {
    const refusedHand = await request(verifyPath, { method: "POST", token });
    assert.ok([401, 403].includes(refusedHand.status), `only the owner: ${refusedHand.status}`);
  }
  const byHand = await request(verifyPath, { method: "POST", token: owner });
  assert.equal(byHand.status, 200, JSON.stringify(byHand.payload));
  row = await prisma.store.findUniqueOrThrow({ where: { id: other.id } });
  assert.deepEqual(
    [row.marketStatus, row.marketHiddenUnverified, row.identityDocumentKind],
    ["listed", false, "without_document"]
  );
  assert.ok(row.identityVerifiedAt && row.identityVerifiedByOwnerId);
  const settled = await prisma.storeIdentityRequest.findUniqueOrThrow({ where: { id: second.id } });
  assert.deepEqual([settled.status, settled.objectKey], ["approved", null]);
  assert.equal(await inBucket(second), false, "its document went with it");
  const [line] = await prisma.platformAuditEvent.findMany({ where: { entityId: other.id } });
  assert.equal(line.metadata.documentKind, "without_document");
  assert.equal(line.actorId, row.identityVerifiedByOwnerId);
  const twice = await request(verifyPath, { method: "POST", token: owner });
  assert.equal(twice.payload.error.code, "IDENTITY_ALREADY_VERIFIED");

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
