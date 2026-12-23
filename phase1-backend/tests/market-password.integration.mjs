/**
 * The market's sign-in by the owner's decision of 2026-12-07: phone + password, a required email
 * confirmed by a link, recovery by that email. No SMS or WhatsApp code anywhere.
 *
 *   1. Sign-up: 201 with a session, the address unconfirmed, a confirmation mail queued with the
 *      link SEALED (no plaintext token in the outbox); a taken phone or email is a 409.
 *   2. Sign-in: one refusal for «unknown phone» and «wrong password»; a disabled account is 403.
 *   3. Buying waits: checkout refuses an unconfirmed shopper before anything else.
 *   4. The link: confirms once; a reused, tampered or superseded link is a 400.
 *   5. A confirmed email changes when both mailboxes agree (ق-417); removing it is refused.
 *   6. Recovery: a reset link for a CONFIRMED address only, back to /market/account, the new
 *      password works and the old one does not.
 *   7. A store's customer row with the same phone is never claimed; the shopper gets his own row.
 *   8. An address with another person's phone is saved without any code.
 *   9. The old code doors are gone.
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.ts";
import {
  SHOPPER_TEST_PASSWORD,
  loginTestShopper,
  registerTestShopper,
} from "./helpers/market-shopper.mjs";
import { confirmBothMailboxes } from "./helpers/email-change.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
process.env.CODIQ_PUBLIC_BASE_URL ??= "https://codiq.test";
// A configured mail channel, so recovery mints a link; nothing here runs the outbox worker.
process.env.CODIQ_SMTP_HOST ??= "smtp.invalid.test";
process.env.CODIQ_SMTP_FROM ??= "codiq.iraq@example.test";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const { openSecret } = await import("../src/auth/secret-box.ts");
const { customerForShopper } = await import("../src/modules/market-cart/checkout/customer.ts");

const testId = `mp${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const phone = (n) => `+9647${n}${digits}${n}`.slice(0, 14);
const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const summary = {};

function client() {
  const jar = new Map();
  const send = async (path, { method = "GET", body, headers = {} } = {}) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        origin: base,
        ...(jar.size ? { cookie: [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const line of response.headers.getSetCookie?.() ?? []) {
      const [pair] = line.split(";");
      const eq = pair.indexOf("=");
      jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1));
    }
    return { status: response.status, payload: await response.json().catch(() => null) };
  };
  return { jar, send };
}

const lastMail = async (eventType, recipient) =>
  prisma.notificationOutbox.findFirst({
    where: { eventType, recipient },
    orderBy: { createdAt: "desc" },
  });
const tokenOf = (link) => new URL(link).searchParams.get("token");

const created = { shoppers: [], stores: [] };
try {
  // ── 1. sign-up ────────────────────────────────────────────────────────────
  const a = client();
  const phoneA = phone(7);
  const emailA = `${testId}-a@codiq.test`;
  const made = await registerTestShopper(a.send, prisma, phoneA, {
    confirmed: false,
    email: emailA.toUpperCase(),
  });
  created.shoppers.push(made.shopper.id);
  assert.equal(made.shopper.emailVerified, false, "the address starts unconfirmed");
  assert.equal(made.shopper.email, emailA, "the address is stored normalized");
  assert.ok(a.jar.size > 0, "sign-up signs in");
  const row = await prisma.shopper.findUniqueOrThrow({ where: { id: made.shopper.id } });
  assert.ok(row.passwordHash && row.passwordHash !== SHOPPER_TEST_PASSWORD, "stored hashed");
  const mail = await lastMail("shopper.email_confirm", emailA);
  assert.ok(mail, "a confirmation mail is queued");
  assert.equal(mail.storeId, null, "storeless, like the reset mail");
  assert.ok(!JSON.stringify(mail.payload).includes("token="), "the link is sealed in the outbox");
  const firstLink = openSecret("email-confirm-link", mail.payload.confirmUrlSealed);
  assert.match(firstLink, /^https:\/\/codiq\.test\/market\/confirm-email\?token=/);

  const again = client();
  const takenPhone = await again.send("/market/auth/register", {
    method: "POST",
    body: {
      phone: phoneA,
      fullName: "آخر",
      email: `${testId}-x@codiq.test`,
      password: "Another!2026Pw",
    },
  });
  assert.equal(takenPhone.status, 409);
  assert.equal(takenPhone.payload.error.code, "SHOPPER_PHONE_TAKEN");
  const takenEmail = await again.send("/market/auth/register", {
    method: "POST",
    body: { phone: phone(8), fullName: "آخر", email: emailA, password: "Another!2026Pw" },
  });
  assert.equal(takenEmail.status, 409);
  assert.equal(takenEmail.payload.error.code, "SHOPPER_EMAIL_TAKEN");
  const weak = await again.send("/market/auth/register", {
    method: "POST",
    body: { phone: phone(8), fullName: "آخر", email: `${testId}-w@codiq.test`, password: "123" },
  });
  assert.equal(weak.status, 400, "the platform's password floor applies");
  summary.register = "ok";

  // ── 2. sign-in ────────────────────────────────────────────────────────────
  const b = client();
  const wrong = await b.send("/market/auth/login", {
    method: "POST",
    body: { phone: phoneA, password: "Wrong!2026Password" },
  });
  const unknown = await b.send("/market/auth/login", {
    method: "POST",
    body: { phone: phone(9), password: "Wrong!2026Password" },
  });
  assert.equal(wrong.status, 401);
  const said = ({ code, message }) => ({ code, message });
  assert.deepEqual(said(wrong.payload.error), said(unknown.payload.error), "nothing says which");
  const local = `07${phoneA.slice(5)}`;
  const signed = await loginTestShopper(b.send, local);
  assert.equal(signed.shopper.id, made.shopper.id, "07… signs in to the +964… account");
  const me = await b.send("/market/me");
  assert.equal(me.payload.shopper.id, made.shopper.id);
  summary.login = "ok";

  // ── 3. buying waits for the address ───────────────────────────────────────
  const blocked = await a.send(`/market/checkout/${testId}-nowhere`, {
    method: "POST",
    headers: { "idempotency-key": `${testId}-blocked-idempotency` },
    body: { addressId: crypto.randomUUID(), fulfilment: "delivery", paymentMethodCode: "cod" },
  });
  assert.equal(blocked.status, 403, JSON.stringify(blocked.payload));
  assert.equal(blocked.payload.error.code, "SHOPPER_EMAIL_UNCONFIRMED");
  summary.buyGate = "ok";

  // ── 4. the confirmation link ──────────────────────────────────────────────
  const resent = await a.send("/market/me/confirm-email/resend", { method: "POST" });
  assert.equal(resent.status, 200);
  const latest = openSecret(
    "email-confirm-link",
    (await lastMail("shopper.email_confirm", emailA)).payload.confirmUrlSealed
  );
  assert.notEqual(latest, firstLink, "a new link");
  const stale = await again.send("/market/auth/confirm-email", {
    method: "POST",
    body: { token: tokenOf(firstLink) },
  });
  assert.equal(stale.status, 400, "a superseded link stops working");
  const tampered = await again.send("/market/auth/confirm-email", {
    method: "POST",
    body: { token: `${tokenOf(latest).slice(0, -2)}xx` },
  });
  assert.equal(tampered.status, 400);
  const confirmed = await again.send("/market/auth/confirm-email", {
    method: "POST",
    body: { token: tokenOf(latest) },
  });
  assert.equal(confirmed.status, 200, JSON.stringify(confirmed.payload));
  const reused = await again.send("/market/auth/confirm-email", {
    method: "POST",
    body: { token: tokenOf(latest) },
  });
  assert.equal(reused.status, 400, "a link works once");
  assert.equal((await a.send("/market/me")).payload.shopper.emailVerified, true);
  const nowGoes = await a.send(`/market/checkout/${testId}-nowhere`, {
    method: "POST",
    headers: { "idempotency-key": `${testId}-goes-idempotency` },
    body: { addressId: crypto.randomUUID(), fulfilment: "delivery", paymentMethodCode: "cod" },
  });
  assert.notEqual(nowGoes.status, 403, "confirmed: checkout reaches the store lookup");
  summary.confirm = "ok";

  // ── 5. changing the address ───────────────────────────────────────────────
  const profile = (email) => ({ fullName: "علي", email, gender: null, interests: [] });
  const emailA2 = `${testId}-a2@codiq.test`;
  const changed = await a.send("/market/me", { method: "PUT", body: profile(emailA2) });
  assert.equal(changed.status, 200, JSON.stringify(changed.payload));
  assert.equal(changed.payload.shopper.email, emailA, "his address is still the confirmed one");
  const agreed = await confirmBothMailboxes(a.send, prisma, emailA, emailA2);
  assert.deepEqual(agreed.payload, { state: "done", email: emailA2 });
  const removed = await a.send("/market/me", { method: "PUT", body: profile(null) });
  assert.equal(removed.status, 422, "the recovery address cannot be removed");
  await prisma.shopper.update({ where: { id: made.shopper.id }, data: { emailVerifiedAt: null } });
  summary.emailChange = "ok";

  // ── 6. recovery ───────────────────────────────────────────────────────────
  const reset = (email) =>
    again.send("/auth/password/reset/request", {
      method: "POST",
      body: { kind: "shopper", email },
    });
  assert.equal((await reset(emailA2)).status, 202);
  assert.equal(
    await prisma.passwordResetToken.count({ where: { subjectId: made.shopper.id } }),
    0,
    "an unconfirmed address recovers nothing"
  );
  await prisma.shopper.update({
    where: { id: made.shopper.id },
    data: { emailVerifiedAt: new Date() },
  });
  assert.equal((await reset(emailA2)).status, 202);
  const resetMail = await lastMail("auth.password_reset", emailA2);
  const resetLink = openSecret("password-reset-link", resetMail.payload.resetUrlSealed);
  const consumed = await again.send("/auth/password/reset/consume", {
    method: "POST",
    body: { token: tokenOf(resetLink), newPassword: "NewMarket!2026Pass" },
  });
  assert.equal(consumed.status, 200, JSON.stringify(consumed.payload));
  assert.equal(consumed.payload.redirectTo, "/market/account");
  const old = await again.send("/market/auth/login", {
    method: "POST",
    body: { phone: phoneA, password: SHOPPER_TEST_PASSWORD },
  });
  assert.equal(old.status, 401, "the old password is gone");
  await loginTestShopper(again.send, phoneA, "NewMarket!2026Pass");
  assert.equal((await b.send("/market/me")).status, 401, "the reset ended every session");
  summary.recovery = "ok";

  // ── 7. no claim by phone ──────────────────────────────────────────────────
  const merchant = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر",
    phone: phone(5),
    email: `${testId}-m@codiq.test`,
    password: "MarketPass!2026Strong",
  });
  assert.equal(merchant.status, 201, JSON.stringify(merchant.payload));
  const store = await prisma.store.create({
    data: {
      merchantId: merchant.payload.account.id,
      name: `سوق ${testId}`,
      slug: `${testId}-s`,
      defaultSubdomain: `${testId}-s`,
    },
  });
  created.stores.push(store.id);
  const theirs = await prisma.customer.create({
    data: {
      storeId: store.id,
      fullName: "صاحب الرقم في المتجر",
      isGuest: true,
      phoneNormalized: phoneA,
      phoneVerifiedAt: new Date(),
    },
  });
  const ref = { id: made.shopper.id, phoneNormalized: phoneA, fullName: "علي" };
  const own = await customerForShopper(store.id, ref, "علي");
  assert.notEqual(own, theirs.id, "the store's row with this phone is not claimed");
  const ownRow = await prisma.customer.findUniqueOrThrow({ where: { id: own } });
  assert.equal(ownRow.shopperId, made.shopper.id);
  assert.equal(ownRow.phoneNormalized, null, "the store's phone key stays with its holder");
  assert.equal(ownRow.phoneVerifiedAt, null, "nothing says the phone was proven");
  assert.equal(await customerForShopper(store.id, ref, "علي"), own, "the same row next time");
  summary.noClaim = "ok";

  // ── 8. address phones are saved as typed ──────────────────────────────────
  const district = await prisma.district.findFirstOrThrow({ where: { governorateKey: "Baghdad" } });
  const address = await again.send("/market/me/addresses", {
    method: "POST",
    body: {
      label: "بيت أهلي",
      recipientName: "أبو علي",
      phone: phone(6),
      altPhone: null,
      governorateKey: "Baghdad",
      districtId: district.id,
      addressLine: "شارع ١٤ رمضان",
      latitude: null,
      longitude: null,
    },
  });
  assert.equal(address.status, 201, JSON.stringify(address.payload));
  summary.addressPhone = "ok";

  // ── 9. the code doors are gone ────────────────────────────────────────────
  for (const path of [
    "/market/auth/code",
    "/market/auth/verify",
    "/market/me/addresses/phone-code",
  ])
    assert.equal((await again.send(path, { method: "POST", body: {} })).status, 404, path);
  summary.oldDoors = "gone";

  console.log(JSON.stringify(summary));
} finally {
  await prisma.customer.deleteMany({ where: { storeId: { in: created.stores } } });
  await prisma.store.deleteMany({ where: { id: { in: created.stores } } });
  await prisma.notificationOutbox.deleteMany({ where: { recipient: { contains: testId } } });
  await prisma.passwordResetToken.deleteMany({ where: { subjectId: { in: created.shoppers } } });
  await prisma.shopper.deleteMany({ where: { id: { in: created.shoppers } } });
  server.close();
  await prisma.$disconnect();
}
