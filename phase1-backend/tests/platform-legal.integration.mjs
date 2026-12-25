/**
 * Platform legal pages — terms of use, privacy policy, merchant terms. Over HTTP.
 *
 *   1. Before the owner publishes anything each page serves its built-in Iraqi default
 *      (version 0); an unknown kind is refused.
 *   2. The owner publishes: a new version, the public page shows it, the previous version
 *      stays readable by number, and the platform audit log has the act.
 *   3. A merchant, a visitor and a cross-origin write are refused; a too-short text is refused.
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.js";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const { sharedState, assertSharedStateRestored } = await import("./helpers/shared-state.ts");

const testId = `lg${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

function client(bearer, origin = base) {
  return async (path, { method = "GET", body } = {}) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        origin,
        ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, payload: await response.json().catch(() => null) };
  };
}
const visitor = client();

const sharedBefore = await sharedState(prisma);
const existing = await prisma.legalDocument.findMany({ select: { id: true } });
try {
  // ── 1. defaults ──────────────────────────────────────────────────────────
  // The suite counts versions from 1: the test database has never had a privacy page published.
  assert.equal(await prisma.legalDocument.count({ where: { kind: "privacy" } }), 0);
  for (const kind of ["terms", "privacy", "merchant_terms"]) {
    const page = await visitor(`/legal/${kind}`);
    assert.equal(page.status, 200, JSON.stringify(page.payload));
    if (kind === "privacy") {
      assert.equal(page.payload.version, 0);
      assert.equal(page.payload.isDefault, true);
    }
    assert.match(page.payload.body, /العراق/);
    assert.ok(page.payload.body.length > 1000, `${kind} default is a real text`);
    // ق-505: a visitor reads whole sentences, with no blank left for somebody to fill.
    assert.doesNotMatch(page.payload.body, /[[\]]/, `${kind} has a blank in it`);
  }
  assert.match((await visitor("/legal/terms")).payload.body, /رقم ١ لسنة ٢٠١٠/);
  // The default privacy text follows what the platform does: sign-in is phone and password
  // with a confirmed email (ق-261, no login codes), and chats are kept and only opened by
  // Codiq support on escalation or a report (ق-262, ق-264).
  const privacy = (await visitor("/legal/privacy")).payload.body;
  assert.match(privacy, /موقعك على الخريطة.*يُحفظ مع عنوانك/, "ق-505: it is kept, and why");
  // ق-392: delivery cash is the merchant's, and never passes through the platform.
  const merchants = (await visitor("/legal/merchant_terms")).payload.body;
  assert.doesNotMatch(merchants, /تُجرى التسوية|تعليق التسوية/);
  assert.match(merchants, /نقد التوصيل لك/);
  assert.doesNotMatch(privacy, /رمز الدخول|رموز الدخول/, "no login codes are sent any more");
  assert.match(privacy, /المحادثات/);
  assert.match(privacy, /دعم المنصّة لا يقرأ محادثتك/);
  assert.match(privacy, /حذف رسالة يخفيها/);
  assert.doesNotMatch((await visitor("/legal/terms")).payload.body, /رمز الدخول/);
  assert.equal((await visitor("/legal/cookies")).status, 422);

  // ── 2. the owner publishes ───────────────────────────────────────────────
  const ownerEmail = `${testId}.owner@codiq.test`;
  const registered = await visitor("/auth/platform/register", {
    method: "POST",
    body: { email: ownerEmail, password: "OwnerPass123!Strong", displayName: "مالك" },
  });
  assert.ok([200, 201].includes(registered.status), JSON.stringify(registered.payload));
  const login = await visitor("/auth/platform/login", {
    method: "POST",
    body: { email: ownerEmail, password: "OwnerPass123!Strong" },
  });
  const owner = client(login.payload.accessToken);

  const admin = await owner("/platform/legal");
  assert.equal(admin.status, 200, JSON.stringify(admin.payload));
  assert.deepEqual(
    admin.payload.documents.map((doc) => doc.current.kind),
    ["terms", "privacy", "merchant_terms"]
  );
  const privacyAdmin = admin.payload.documents[1];
  assert.equal(privacyAdmin.current.isDefault, true);
  assert.deepEqual(privacyAdmin.versions, []);

  const first = await owner("/platform/legal/privacy", {
    method: "PUT",
    body: { title: "سياسة الخصوصية", body: `نسخة أولى ${testId} — شركة كوديك المحدودة، بغداد.` },
  });
  assert.equal(first.status, 200, JSON.stringify(first.payload));
  assert.equal(first.payload.version, 1);
  const second = await owner("/platform/legal/privacy", {
    method: "PUT",
    body: { title: "سياسة الخصوصية (محدّثة)", body: `نسخة ثانية ${testId} — نص أطول قليلاً.` },
  });
  assert.equal(second.payload.version, 2);

  const live = await visitor("/legal/privacy");
  assert.equal(live.payload.version, 2);
  assert.equal(live.payload.isDefault, false);
  assert.equal(live.payload.title, "سياسة الخصوصية (محدّثة)");
  assert.ok(live.payload.body.includes(`نسخة ثانية ${testId}`));
  const old = await visitor("/legal/privacy?version=1");
  assert.ok(old.payload.body.includes(`نسخة أولى ${testId}`));
  assert.equal((await visitor("/legal/privacy?version=99")).status, 404);

  const history = (await owner("/platform/legal")).payload.documents[1].versions;
  assert.deepEqual(
    history.map((row) => row.version),
    [2, 1]
  );
  const audited = await prisma.platformAuditEvent.count({
    where: {
      action: "legal_document_published",
      entityType: "legal_document",
      entityLabel: { in: ["سياسة الخصوصية — النسخة 1", "سياسة الخصوصية (محدّثة) — النسخة 2"] },
      createdAt: { gte: new Date(Date.now() - 60_000) },
    },
  });
  assert.equal(audited, 2);

  // ── 3. refusals ──────────────────────────────────────────────────────────
  const password = "LegalPages!2026Strong";
  const reg = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر",
    phone: `+96475${digits}4`.slice(0, 14),
    email: `${testId}@codiq.test`,
    password,
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.payload));
  const merchantLogin = await visitor("/auth/merchant/login", {
    method: "POST",
    body: { identifier: `${testId}@codiq.test`, password },
  });
  const merchant = client(merchantLogin.payload.accessToken);
  const edit = {
    method: "PUT",
    body: { title: "اختطاف", body: "نص يحاول تغيير الشروط بلا صلاحية." },
  };
  assert.ok([401, 403].includes((await merchant("/platform/legal/terms", edit)).status));
  assert.ok([401, 403].includes((await visitor("/platform/legal/terms", edit)).status));
  assert.ok([401, 403].includes((await merchant("/platform/legal")).status));
  const foreign = client(login.payload.accessToken, "https://evil.example");
  assert.equal((await foreign("/platform/legal/terms", edit)).status, 403);
  const short = await owner("/platform/legal/terms", {
    method: "PUT",
    body: { title: "x", body: "قصير" },
  });
  assert.equal(short.status, 422);
  assert.equal((await visitor("/legal/privacy")).payload.version, 2, "nothing published by them");
  console.log("platform legal pages: defaults, versions, audit, refusals ✓");
} finally {
  await prisma.legalDocument.deleteMany({
    where: { id: { notIn: existing.map((row) => row.id) } },
  });
  server.close();
  await assertSharedStateRestored(prisma, sharedBefore, "platform-legal");
  await prisma.$disconnect();
}
