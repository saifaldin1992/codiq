/**
 * Ideas study ح-1 — the merchant's OPTIONAL second factor, end to end:
 *
 *   1. off by default, and the sign-in answers what it always answered;
 *   2. enrolment is two steps — `begin` asks for the password and enables nothing, a wrong code
 *      enables nothing;
 *   3. on: the password alone is refused with SECOND_FACTOR_REQUIRED, a wrong code
 *      with INVALID_SECOND_FACTOR, and a right code signs in — once (no replay);
 *   4. a recovery code signs in once and says so; the count drops;
 *   5. off needs the current password; afterwards the plain sign-in works again;
 *   6. the secret at rest is sealed (never the base32 the app received).
 *
 * Run: pnpm merchant-totp:test
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `mtotp-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "mtotp-test-secret-only-not-for-production"
);
const { totpForCounter, base32Decode, currentStep } = await import("../src/auth/totp.ts");

const codeFor = (secret, step = currentStep()) => totpForCounter(base32Decode(secret), step);
const summary = {};

try {
  const email = `${testId}@codiq.test`;
  const password = "MerchantTotpPass!2026";
  const phone = `+96477${String(Date.now()).slice(-8)}`;
  const registered = await registerMerchantDirect({
    ownerName: "تاجر التحقّق",
    phone,
    email,
    password,
    businessName: "متجر التحقّق بخطوتين",
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const merchantId = registered.payload.account.id;
  await prisma.store.create({
    data: { merchantId, name: "متجر التحقّق", slug: testId, defaultSubdomain: testId },
  });
  const signIn = (extra = {}) =>
    request("/auth/merchant/login", {
      method: "POST",
      body: { identifier: email, password, ...extra },
    });

  // ── 1. off by default ────────────────────────────────────────────────────
  const plain = await signIn();
  assert.equal(plain.status, 200, JSON.stringify(plain.payload));
  assert.equal("usedRecoveryCode" in plain.payload, false);
  const token = plain.payload.accessToken;
  const off = await request("/merchant/security/totp", { token });
  assert.equal(off.status, 200, JSON.stringify(off.payload));
  assert.equal(off.payload.totp.enabled, false, "ح-1: nobody is enrolled until he asks");

  // ── 2. two-step enrolment ────────────────────────────────────────────────
  const begun = await request("/merchant/security/totp/begin", {
    method: "POST",
    token,
    body: { password },
  });
  assert.equal(begun.status, 200, JSON.stringify(begun.payload));
  const secret = begun.payload.secret;
  assert.match(begun.payload.uri, /^otpauth:\/\/totp\//);
  assert.equal((await signIn()).status, 200, "begin enables nothing");
  const wrongConfirm = await request("/merchant/security/totp/confirm", {
    method: "POST",
    token,
    body: { code: "000000" === codeFor(secret) ? "111111" : "000000" },
  });
  assert.equal(wrongConfirm.status, 422);
  assert.equal(wrongConfirm.payload.error.code, "INVALID_TOTP_CODE");
  const enrolStep = currentStep();
  const confirmed = await request("/merchant/security/totp/confirm", {
    method: "POST",
    token,
    body: { code: codeFor(secret, enrolStep) },
  });
  assert.equal(confirmed.status, 200, JSON.stringify(confirmed.payload));
  const recoveryCodes = confirmed.payload.recoveryCodes;
  assert.equal(recoveryCodes.length, 10);
  const stored = await prisma.merchant.findUniqueOrThrow({
    where: { id: merchantId },
    select: { totpSecret: true, totpEnabledAt: true },
  });
  assert.ok(stored.totpEnabledAt);
  assert.ok(!stored.totpSecret.includes(secret), "the secret at rest is sealed, not base32");

  // ── 3. on: the password alone is not enough ──────────────────────────────
  const passwordOnly = await signIn();
  assert.equal(passwordOnly.status, 401);
  assert.equal(passwordOnly.payload.error.code, "SECOND_FACTOR_REQUIRED");
  const wrongCode = await signIn({ totpCode: "123456" === codeFor(secret) ? "654321" : "123456" });
  assert.equal(wrongCode.status, 401);
  assert.equal(wrongCode.payload.error.code, "INVALID_SECOND_FACTOR");
  const wrongPassword = await request("/auth/merchant/login", {
    method: "POST",
    body: { identifier: email, password: "not-his-password", totpCode: codeFor(secret) },
  });
  assert.equal(
    wrongPassword.payload.error.code,
    "INVALID_MERCHANT_CREDENTIALS",
    "a right code never rescues a wrong password"
  );
  // The enrolment spent its own step, so the next step's code — inside the ±1 window
  // whether or not the clock has moved on — is the one his phone shows next.
  const nextCode = codeFor(secret, enrolStep + 1);
  const withCode = await signIn({ totpCode: nextCode });
  assert.equal(withCode.status, 200, JSON.stringify(withCode.payload));
  const replay = await signIn({ totpCode: nextCode });
  assert.equal(replay.status, 401, "a code signs in once");
  assert.equal(replay.payload.error.code, "INVALID_SECOND_FACTOR");

  // ── 4. a recovery code, once ─────────────────────────────────────────────
  const recovered = await signIn({ totpCode: recoveryCodes[0].toLowerCase() });
  assert.equal(recovered.status, 200, JSON.stringify(recovered.payload));
  assert.equal(recovered.payload.usedRecoveryCode, true, "a spent recovery code is said out loud");
  assert.equal((await signIn({ totpCode: recoveryCodes[0] })).status, 401, "…and only once");
  const status = await request("/merchant/security/totp", { token });
  assert.equal(status.payload.totp.enabled, true);
  assert.equal(status.payload.totp.recoveryCodesLeft, 9);

  // ── 5. off needs the password ────────────────────────────────────────────
  const noPassword = await request("/merchant/security/totp/disable", {
    method: "POST",
    token,
    body: { password: "wrong-password" },
  });
  assert.equal(noPassword.status, 422);
  assert.equal(noPassword.payload.error.code, "INVALID_PASSWORD");
  const disabled = await request("/merchant/security/totp/disable", {
    method: "POST",
    token,
    body: { password },
  });
  assert.equal(disabled.status, 204, JSON.stringify(disabled.payload));
  assert.equal((await signIn()).status, 200, "off: the password alone signs in again");
  assert.equal(
    await prisma.merchantRecoveryCode.count({ where: { merchantId } }),
    0,
    "switching off removes every recovery code"
  );

  summary.merchantTotp = {
    offByDefault: true,
    twoStepEnrolment: true,
    codeSingleUse: true,
    recoveryCodes: 10,
    offNeedsPassword: true,
  };
  console.log(JSON.stringify({ suite: "merchant-totp", status: "passed", summary }, null, 2));
} finally {
  await prisma.$disconnect();
  server.close();
}
