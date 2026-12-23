/**
 * ق-417 — protecting an account, and the crowd behind one address.
 *
 *   1. TEN WRONG CODES stop the second step of a sign-in and mail the account's own address, once;
 *      a right code then waits with the rest, and a new password ends the wait.
 *   2. THE SECOND FACTOR is switched on, like off, by the current password, and the address is told.
 *   3. THE SIGN-IN ADDRESS changes when both mailboxes confirm, in either order; never on one, nor on
 *      a cancelled, an expired or a replaced request. For the owner and for the market's shopper.
 *   4. A STORE'S STAFF change their store: a value that covers every store of the merchant is his,
 *      or his merchant-level manager's, and another store answers 403.
 *   5. SIXTY CUSTOMERS behind one address all order, sign up and sign in, while one phone keeps its
 *      own budget.
 *
 * The rate limits here are the real ones: nothing empties them between requests but `clearLimits`.
 *
 * Run: pnpm account-protection:test
 */
import assert from "node:assert/strict";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { emailChangeTokens } from "./helpers/email-change.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { jsonRequest } from "./helpers/json-request.mjs";
import { registerAndSignInMerchant } from "./helpers/merchant-sign-in.mjs";
import { ownStaffPassword } from "./helpers/own-staff-password.ts";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
process.env.CODIQ_ENCRYPTION_KEY ??= "protect-test-root-not-a-secret-0123456789abcdef";
process.env.CODIQ_SMTP_HOST = "smtp.invalid.test";
process.env.CODIQ_SMTP_FROM = "codiq@example.test";
process.env.CODIQ_PUBLIC_BASE_URL = "https://protect.example.test";
const testId = `protect-${Date.now()}`;
const digits = String(Date.now()).slice(-8);
const { prisma, server, base } = await startTestApi("protect-test-secret-only");
const request = jsonRequest(base);
const { totpForCounter, base32Decode, currentStep } = await import("../src/auth/totp.ts");
const { openSecret } = await import("../src/auth/secret-box.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");

const password = "ProtectedPass!2026";
const clearLimits = () => prisma.storefrontRateLimit.deleteMany({});
const codeFor = (secret, step = currentStep()) => totpForCounter(base32Decode(secret), step);
const wrongCode = (secret) => {
  const near = [-1, 0, 1, 2].map((shift) => codeFor(secret, currentStep() + shift));
  return ["000000", "111111", "222222", "333333", "444444"].find((code) => !near.includes(code));
};
const mails = (recipient, eventType) =>
  prisma.notificationOutbox.findMany({
    where: { recipient, eventType },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
const notices = async (recipient) =>
  (await mails(recipient, "account.security_notice")).map((mail) => mail.payload.notice);

const summary = {};

async function tenWrongCodes(merchant) {
  const signIn = (extra) =>
    request("/auth/merchant/login", {
      method: "POST",
      body: { identifier: merchant.email, password, ...extra },
    });
  const begin = (body) =>
    request("/merchant/security/totp/begin", { method: "POST", token: merchant.token, body });

  const bare = await begin();
  assert.equal(bare.status, 422, `no password, no second factor: ${JSON.stringify(bare.payload)}`);
  const wrong = await begin({ password: "not-his-password" });
  assert.equal(wrong.payload.error.code, "INVALID_PASSWORD", JSON.stringify(wrong.payload));
  const begun = await begin({ password });
  assert.equal(begun.status, 200, JSON.stringify(begun.payload));
  const { secret } = begun.payload;
  const confirmed = await request("/merchant/security/totp/confirm", {
    method: "POST",
    token: merchant.token,
    body: { code: codeFor(secret) },
  });
  assert.equal(confirmed.status, 200, JSON.stringify(confirmed.payload));
  assert.deepEqual(await notices(merchant.email), ["second_factor_on"], "the address is told");
  await prisma.merchant.update({
    where: { id: merchant.merchantId },
    data: { totpLastStep: null },
  });
  await clearLimits();

  for (let attempt = 1; attempt <= 10; attempt += 1) {
    const refused = await signIn({ totpCode: wrongCode(secret) });
    assert.equal(refused.status, 401, `wrong code ${attempt}: ${JSON.stringify(refused.payload)}`);
    assert.equal(refused.payload.error.code, "INVALID_SECOND_FACTOR");
  }
  for (const code of [wrongCode(secret), codeFor(secret)]) {
    const stopped = await signIn({ totpCode: code });
    assert.equal(stopped.status, 429, JSON.stringify(stopped.payload));
    assert.equal(stopped.payload.error.code, "SECOND_FACTOR_STOPPED");
  }
  assert.deepEqual(
    await notices(merchant.email),
    ["second_factor_on", "second_factor_stopped"],
    "ten wrong codes mail him once"
  );
  // A wrong password never reaches the code, so it neither spends nor reveals the wait.
  const stranger = await signIn({ password: "not-his-password", totpCode: "000000" });
  assert.equal(stranger.status, 401);

  const newPassword = `${password}-new`;
  const changed = await request("/auth/password", {
    method: "POST",
    token: merchant.token,
    body: { currentPassword: password, newPassword },
  });
  assert.equal(changed.status, 200, JSON.stringify(changed.payload));
  const back = await signIn({ password: newPassword, totpCode: codeFor(secret) });
  assert.equal(back.status, 200, `a new password ends the wait: ${JSON.stringify(back.payload)}`);

  // A right code empties the count: nine wrong, one right, nine wrong — never stopped.
  for (let round = 0; round < 2; round += 1) {
    for (let attempt = 0; attempt < 9; attempt += 1)
      assert.equal(
        (await signIn({ password: newPassword, totpCode: wrongCode(secret) })).status,
        401
      );
    await prisma.merchant.update({
      where: { id: merchant.merchantId },
      data: { totpLastStep: null },
    });
    await prisma.storefrontRateLimit.deleteMany({ where: { scope: "dashboard_login" } });
    const right = await signIn({ password: newPassword, totpCode: codeFor(secret) });
    assert.equal(right.status, 200, JSON.stringify(right.payload));
  }
  const off = await request("/merchant/security/totp/disable", {
    method: "POST",
    token: back.payload.accessToken,
    body: { password: newPassword },
  });
  assert.equal(off.status, 204, JSON.stringify(off.payload));
  assert.equal((await notices(merchant.email)).at(-1), "second_factor_off");
  for (const mail of await mails(merchant.email, "account.security_notice")) {
    const text = renderMessage(mail);
    assert.ok(text.subject && text.body.includes("إن لم"), "each notice says what to do");
  }
  summary.secondFactor = "ten wrong codes stop it; the password switches it on and off";
  return back.payload.accessToken;
}

/** The two tokens the last request mailed, and what the two mails say. */
async function linksFor(from, to) {
  for (const recipient of [from, to]) {
    const mail = (await mails(recipient, "account.email_change")).at(-1);
    const link = openSecret("email-change-link", mail.payload.linkSealed);
    assert.ok(
      renderMessage(mail).body.includes(link),
      `${recipient}: the message carries its link`
    );
  }
  return emailChangeTokens(prisma, from, to);
}
const confirm = (token) =>
  request("/auth/email-change/confirm", { method: "POST", body: { token } });
const refusedLink = async (token, why) => {
  const answer = await confirm(token);
  assert.equal(answer.status, 400, `${why}: ${JSON.stringify(answer.payload)}`);
  assert.equal(answer.payload.error.code, "EMAIL_CHANGE_LINK_INVALID");
};

/** The rules of a change, for one account: `ask(email)`, `address()`, `pending()`, `cancel()`. */
async function twoConfirmations(account, taken) {
  const from = await account.address();
  const to = `${testId}.${account.name}.new@codiq.test`;
  await clearLimits();

  const conflict = await account.ask(taken);
  assert.equal(conflict.status, 409, `an address in use: ${JSON.stringify(conflict.payload)}`);
  assert.equal(await account.pending(), null, "and nobody is mailed about it");

  assert.equal((await account.ask(to)).status, 200);
  assert.equal(await account.address(), from, "asking changes nothing");
  const pending = await account.pending();
  assert.equal(pending.email, to);
  assert.deepEqual([pending.currentConfirmed, pending.newConfirmed], [false, false]);

  // Replaced: the first pair of links dies when a second is asked for.
  const first = await linksFor(from, to);
  assert.equal((await account.ask(to)).status, 200);
  await refusedLink(first.next, "a replaced request");
  // Cancelled.
  const second = await linksFor(from, to);
  assert.equal((await account.cancel()).status, 200);
  await refusedLink(second.current, "a cancelled request");
  // Expired.
  assert.equal((await account.ask(to)).status, 200);
  const third = await linksFor(from, to);
  const past = new Date(Date.now() - 1000);
  await prisma.emailChangeRequest.updateMany({
    where: { newEmail: to, cancelledAt: null },
    data: { expiresAt: past },
  });
  assert.equal(await account.pending(), null);
  await refusedLink(third.current, "an expired request");

  // One mailbox is not enough, however often it agrees; the order does not matter.
  assert.equal((await account.ask(to)).status, 200);
  const links = await linksFor(from, to);
  const [one, other] = account.newFirst ? [links.next, links.current] : [links.current, links.next];
  for (let press = 0; press < 2; press += 1) {
    const waiting = await confirm(one);
    assert.equal(waiting.status, 200, JSON.stringify(waiting.payload));
    assert.deepEqual(waiting.payload, {
      state: "waiting",
      waitingFor: account.newFirst ? "current" : "new",
    });
  }
  assert.equal(await account.address(), from, "one confirmation changes nothing");
  const both = await confirm(other);
  assert.equal(both.status, 200, JSON.stringify(both.payload));
  assert.deepEqual(both.payload, { state: "done", email: to });
  assert.equal(await account.address(), to);
  await refusedLink(one, "a finished request");
  assert.equal(await account.pending(), null);
}

async function ownerChangesAddress(taken) {
  const token = await platformOwnerToken(request, testId);
  const ownerId = (
    await prisma.platformOwner.findUniqueOrThrow({
      where: { email: `${testId}.owner@codiq.test` },
      select: { id: true },
    })
  ).id;
  const url = "/platform/security/email-change";
  await twoConfirmations(
    {
      name: "owner",
      newFirst: false,
      ask: (email) =>
        request("/platform/security/email", {
          method: "POST",
          token,
          body: { currentPassword: "OwnerPass123!Strong", email },
        }),
      address: async () =>
        (await prisma.platformOwner.findUniqueOrThrow({ where: { id: ownerId } })).email,
      pending: async () => (await request(url, { token })).payload.pending,
      cancel: () => request(url, { method: "DELETE", token }),
    },
    taken
  );
  const { action } = await prisma.platformAuditEvent.findFirstOrThrow({
    where: { entityId: ownerId, action: "owner_email_changed" },
  });
  summary.owner = action;
}

async function shopperChangesAddress() {
  const person = async (name, phone) => {
    const browser = cookieBrowser(base);
    const email = `${testId}.${name}@codiq.test`;
    const made = await browser.request("/market/auth/register", {
      method: "POST",
      body: { phone, fullName: name, email, password },
    });
    assert.equal(made.status, 201, JSON.stringify(made.payload));
    return { browser, email, id: made.payload.shopper.id };
  };
  const one = await person("one", `0781${digits}`.slice(0, 11));
  const two = await person("two", `0782${digits}`.slice(0, 11));
  const save = (who, email) =>
    who.browser.request("/market/me", {
      method: "PUT",
      body: { fullName: "متسوّق", email, gender: null, interests: [] },
    });
  const addressOf = async (who) =>
    (await prisma.shopper.findUniqueOrThrow({ where: { id: who.id } })).email;

  // Never confirmed: a mistyped address is corrected at once, and the new one confirms itself.
  const corrected = `${testId}.corrected@codiq.test`;
  assert.equal((await save(two, corrected)).status, 200);
  assert.equal(await addressOf(two), corrected);

  await prisma.shopper.update({ where: { id: one.id }, data: { emailVerifiedAt: new Date() } });
  await twoConfirmations(
    {
      name: "shopper",
      newFirst: true,
      ask: (email) => save(one, email),
      address: () => addressOf(one),
      pending: async () => (await one.browser.request("/market/me/email-change")).payload.pending,
      cancel: () => one.browser.request("/market/me/email-change", { method: "DELETE" }),
    },
    corrected
  );
  const after = await prisma.shopper.findUniqueOrThrow({ where: { id: one.id } });
  assert.equal(after.fullName, "متسوّق", "the rest of the form is saved at once");
  assert.ok(after.emailVerifiedAt, "his new mailbox has confirmed itself");
  summary.shopper = "both mailboxes, in either order";
}

async function staffOfOneStore(merchant) {
  const [mine, sister] = merchant.stores;
  const manager = await storeManager(merchant, mine.slug);
  const wide = await merchantLevelManager(merchant, mine.slug);
  const setting = (slug, token, value) =>
    request(`/merchant/stores/${slug}/config/marketing.daily_cap`, {
      method: "PUT",
      token,
      body: { value, reason: "فحص" },
    });
  const views = await request(`/merchant/stores/${mine.slug}/config`, { token: manager });
  assert.equal(views.status, 200, JSON.stringify(views.payload));
  assert.equal(views.payload.everyStore, false, "the screen shows him the value, not the button");

  const refused = await setting(mine.slug, manager, 3);
  assert.equal(refused.status, 403, `one store's manager: ${JSON.stringify(refused.payload)}`);
  assert.equal(refused.payload.error.code, "MERCHANT_WIDE_SETTING_DENIED");
  const outside = await request(`/merchant/stores/${sister.slug}/config`, { token: manager });
  assert.equal(outside.status, 403, JSON.stringify(outside.payload));
  for (const token of [merchant.token, wide]) {
    const allowed = await setting(mine.slug, token, 4);
    assert.equal(allowed.status, 200, JSON.stringify(allowed.payload));
  }
  summary.staff = "a store's staff change their store alone";
}

async function storeManager(merchant, slug) {
  const email = `${testId}.sm@codiq.test`;
  const temporary = "Provision123!";
  const hired = await request(`/merchant/stores/${slug}/team`, {
    method: "POST",
    token: merchant.token,
    body: {
      email,
      displayName: "مدير متجر",
      temporaryPassword: temporary,
      roleCode: "store_manager",
    },
  });
  assert.equal(hired.status, 201, JSON.stringify(hired.payload));
  await ownStaffPassword(base, slug, email, temporary);
  return staffToken(slug, email, temporary);
}
async function merchantLevelManager(merchant, slug) {
  const email = `${testId}.mm@codiq.test`;
  const temporary = "Provision123!";
  const seated = await request("/merchant/team", {
    method: "POST",
    token: merchant.token,
    body: { email, displayName: "المدير العام", temporaryPassword: temporary, roleCode: "manager" },
  });
  assert.equal(seated.status, 201, JSON.stringify(seated.payload));
  await ownStaffPassword(base, slug, email, temporary);
  return staffToken(slug, email, temporary);
}
async function staffToken(slug, email, pass) {
  const signed = await request(`/auth/staff/stores/${slug}/login`, {
    method: "POST",
    body: { email, password: pass },
  });
  assert.equal(signed.status, 200, JSON.stringify(signed.payload));
  return signed.payload.accessToken;
}

const CROWD = 60;
const phoneOf = (n) => `0790${String(1000000 + n)}`;

async function crowdBehindOneAddress(store) {
  const product = await prisma.product.create({
    data: {
      storeId: store.id,
      sku: `${testId}-P`,
      name: "قميص",
      priceIqd: 20000,
      stockQuantity: 500,
      landingEnabled: true,
    },
  });
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id },
  });
  await prisma.store.update({
    where: { id: store.id },
    data: { guestCheckoutEnabled: true, productLandingMode: "all" },
  });
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const at = `/store/${store.slug}`;
  const landing = (n, key) =>
    cookieBrowser(base).request(`${at}/checkout/landing`, {
      method: "POST",
      headers: { "idempotency-key": `${testId}-l-${key}` },
      body: {
        variantId: variant.id,
        quantity: 1,
        fullName: `زبون ${n}`,
        phone: phoneOf(n),
        governorate: "Baghdad",
        city: "بغداد",
        fullAddress: "حي الجامعة، زقاق ٤",
      },
    });
  const guest = async (n) => {
    const browser = cookieBrowser(base);
    const added = await browser.request(`${at}/cart/items`, {
      method: "POST",
      body: { productId: product.id, quantity: 1 },
    });
    if (added.status !== 200) return added;
    return browser.request(`${at}/checkout/guest`, {
      method: "POST",
      headers: { "idempotency-key": `${testId}-g-${n}` },
      body: {
        cartVersion: added.payload.cart.version,
        fullName: `زبون ${n}`,
        phone: phoneOf(100 + n),
        address: {
          recipientName: `زبون ${n}`,
          fullAddress: "حي المنصور، شارع ١٤",
          city: "بغداد",
          governorate: "Baghdad",
          phoneContact: phoneOf(100 + n),
        },
        paymentMethodCode: "cod",
      },
    });
  };
  const account = (n) => ({ phone: phoneOf(200 + n), password });
  const doors = {
    "the landing page": (n) => landing(n, n),
    "the guest checkout": guest,
    "the store's sign-up": (n) =>
      request(`${at}/account/register`, {
        method: "POST",
        body: { ...account(n), fullName: `زبون ${n}`, email: `${testId}.c${n}@codiq.test` },
      }),
    "the store's sign-in": (n) =>
      request(`${at}/account/login`, { method: "POST", body: account(n) }),
    "the market's sign-up": (n) =>
      request("/market/auth/register", {
        method: "POST",
        body: { ...account(n), fullName: `متسوّق ${n}`, email: `${testId}.m${n}@codiq.test` },
      }),
    "the market's sign-in": (n) =>
      request("/market/auth/login", { method: "POST", body: account(n) }),
  };
  await clearLimits();
  for (const [door, knock] of Object.entries(doors)) {
    for (let n = 0; n < CROWD; n += 1) {
      const answer = await knock(n);
      assert.ok(
        [200, 201].includes(answer.status),
        `${door}, customer ${n + 1} of ${CROWD}: ${answer.status} ${JSON.stringify(answer.payload)}`
      );
    }
  }

  // One phone still has its own budget, however it is written.
  let last;
  for (let n = 0; n < 13; n += 1) last = await landing(0, `again-${n}`);
  assert.equal(last.status, 429, "one phone's thirteenth order in ten minutes waits");
  const guess = (phone) =>
    request(`${at}/account/login`, { method: "POST", body: { phone, password: "wrong" } });
  const local = phoneOf(300);
  const spelled = [local, `+964${local.slice(1)}`, `00964${local.slice(1)}`];
  for (let n = 0; n < 12; n += 1) assert.equal((await guess(spelled[n % 3])).status, 401);
  assert.equal((await guess(spelled[0])).status, 429, "guesses at one account stop at twelve");
  assert.equal((await guess(phoneOf(301))).status, 401, "his neighbour still signs in");
  summary.crowd = `${CROWD} at each of ${Object.keys(doors).length} doors`;
}

try {
  const signed = await registerAndSignInMerchant(
    request,
    {
      email: `${testId}.merchant@codiq.test`,
      phone: `+96477${digits}`,
      businessName: "تاجر الحماية",
      password,
    },
    async (merchantId) => {
      const store = (tag) =>
        prisma.store.create({
          data: {
            merchantId,
            name: `متجر ${tag}`,
            slug: `${testId}-${tag}`,
            defaultSubdomain: `${testId}-${tag}`,
          },
        });
      // One after the other: he signs in to the first of them.
      return [await store("a"), await store("b")];
    }
  );
  const merchant = { ...signed, email: `${testId}.merchant@codiq.test` };
  await crowdBehindOneAddress(merchant.stores[0]);
  await clearLimits();
  await staffOfOneStore(merchant);
  await clearLimits();
  await ownerChangesAddress(merchant.email);
  await clearLimits();
  await shopperChangesAddress();
  await clearLimits();
  await tenWrongCodes(merchant);
  console.log(JSON.stringify({ suite: "account-protection", status: "passed", ...summary }));
} finally {
  server.close();
  await prisma.$disconnect();
}
