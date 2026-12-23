/**
 * ق-416 — the platform's names, and what a suspension leaves behind it.
 *
 *   1. NAMES: no store takes a slug that begins with the platform's name, at any door or in the
 *      database, and no such host opens a store;
 *   2. LIFTING a merchant's suspension gives every store the state it had: open, paused with its
 *      own message, or closed; a store the platform stopped by a decision of its own stays stopped;
 *   3. LIFTING a store's suspension does the same for the one store, and waits while its merchant
 *      is suspended;
 *   4. NO OPEN STORE: the merchant signs in all the same, on the switch that opens a store he
 *      closed, or on his subscription; a suspended merchant does not.
 *
 * Run: pnpm suspension-states:test
 */
import assert from "node:assert/strict";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";

const testId = `susp-${Date.now()}`;
const digits = String(Date.now()).slice(-8);
const password = "SuspensionStates!2026";
process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
const { prisma, server, request } = await startTestApi(
  "suspension-states-test-secret-only-not-for-production"
);

try {
  const owner = await platformOwnerToken(request, testId);
  const send = (method, path, token, body) => request(path, { method, token, body });
  const ok = (answer) => {
    assert.ok(answer.status < 300, `${answer.status} ${JSON.stringify(answer.payload)}`);
    return answer.payload;
  };
  let n = 0;
  /** A merchant and one store per tag, named `${testId}-<tag>`. */
  const merchant = async (...tags) => {
    n += 1;
    const email = `${testId}.${n}@codiq.test`;
    const made = await registerMerchantDirect({
      ownerName: "صاحب المتجر",
      businessName: `تاجر ${n}`,
      phone: `+9647${n}${digits}`,
      email,
      password,
    });
    const merchantId = made.payload.account.id;
    const slugs = Object.fromEntries(tags.map((tag) => [tag, `${testId}-${tag}`]));
    for (const slug of Object.values(slugs))
      await prisma.store.create({ data: { merchantId, name: slug, slug, defaultSubdomain: slug } });
    const signIn = () =>
      send("POST", "/auth/merchant/login", undefined, { identifier: email, password });
    return { merchantId, slugs, signIn };
  };
  const statusOf = async (slug) =>
    (await prisma.store.findUniqueOrThrow({ where: { slug }, select: { status: true } })).status;
  const statuses = async (slugs) =>
    Object.fromEntries(
      await Promise.all(
        Object.entries(slugs).map(async ([tag, slug]) => [tag, await statusOf(slug)])
      )
    );
  const suspend = async ({ merchantId }, suspended) =>
    ok(
      await send("POST", `/platform/merchants/${merchantId}/suspension`, owner, {
        suspended,
        reason: "بلاغات زبائن",
      })
    ).suspension;
  const platformSets = (slug, status, message = null) =>
    send("PATCH", `/platform/stores/${slug}/status`, owner, { status, message });
  const merchantSets = async (who, slug, body) => {
    const { accessToken } = ok(await who.signIn());
    const switched = ok(
      await send("POST", "/merchant/stores/switch", accessToken, { storeSlug: slug })
    );
    return ok(await send("PUT", `/merchant/stores/${slug}/status`, switched.accessToken, body));
  };

  // ── 1. the platform's names ────────────────────────────────────────────────
  const many = await merchant("open", "paused", "closed", "stopped");
  const signedIn = ok(await many.signIn());
  for (const storeSlug of ["codiqos", "codiq-iraq", "codiqstore", "market"]) {
    const byStranger = await send("POST", "/public/merchants/register", undefined, {
      ownerName: "زائر",
      phone: `+96479${digits}`,
      businessName: "متجر",
      storeName: "متجر",
      storeSlug,
      email: `${testId}.names@codiq.test`,
      password,
    });
    assert.deepEqual(
      [byStranger.status, byStranger.payload.error?.code],
      [422, "RESERVED_STORE_SLUG"],
      storeSlug
    );
    const byMerchant = await send("POST", "/merchant/stores", signedIn.accessToken, {
      name: "متجر",
      slug: storeSlug,
    });
    assert.equal(byMerchant.payload.error?.code, "RESERVED_STORE_SLUG", storeSlug);
    for (const column of ["slug", "defaultSubdomain"])
      await assert.rejects(
        prisma.store.update({ where: { slug: many.slugs.open }, data: { [column]: storeSlug } }),
        /CODIQ_RESERVED_STORE_SLUG/,
        `the database refuses ${storeSlug} as ${column}`
      );
  }
  assert.equal((await request("/public/store-for-host?host=codiqos.com")).status, 404);

  // ── 2. a merchant's suspension, and its end ────────────────────────────────
  await merchantSets(many, many.slugs.paused, { status: "paused", message: "نرجع بعد العيد" });
  await merchantSets(many, many.slugs.closed, { status: "closed" });
  ok(await platformSets(many.slugs.stopped, "suspended", "مراجعة بلاغات"));
  const before = { open: "active", paused: "paused", closed: "closed", stopped: "suspended" };
  assert.deepEqual(await statuses(many.slugs), before);

  assert.equal((await suspend(many, true)).storesAffected, 3, "the fourth was stopped already");
  assert.deepEqual(new Set(Object.values(await statuses(many.slugs))), new Set(["suspended"]));
  assert.equal((await many.signIn()).status, 401, "a suspended merchant does not sign in");
  assert.equal((await suspend(many, false)).storesAffected, 3);
  assert.deepEqual(await statuses(many.slugs), before, "each store is what it was");
  assert.equal(
    (await request(`/store/${many.slugs.paused}/public-config`)).payload.vacation?.message,
    "نرجع بعد العيد",
    "…its message with it"
  );
  assert.equal((await request(`/store/${many.slugs.closed}/public-config`)).status, 404);

  // A decision on one store, taken while its merchant is suspended, outlives his suspension.
  await suspend(many, true);
  assert.equal(
    (await platformSets(many.slugs.open, "active")).payload.error.code,
    "MERCHANT_STILL_SUSPENDED"
  );
  ok(await platformSets(many.slugs.open, "suspended", "بلاغ على هذا المتجر"));
  await suspend(many, false);
  assert.deepEqual(await statuses(many.slugs), { ...before, open: "suspended" });

  // ── 3. one store's suspension, and its end ─────────────────────────────────
  assert.equal(ok(await platformSets(many.slugs.open, "active")).status, "active");
  assert.equal(ok(await platformSets(many.slugs.stopped, "active")).status, "active");
  for (const tag of ["paused", "closed"]) {
    ok(await platformSets(many.slugs[tag], "suspended", "رسالة المنصّة"));
    assert.equal(ok(await platformSets(many.slugs[tag], "active")).status, tag);
  }
  assert.equal(
    (await request(`/store/${many.slugs.paused}/public-config`)).payload.vacation?.message,
    "نرجع بعد العيد",
    "the merchant's own message, not the platform's"
  );

  // ── 4. no open store ───────────────────────────────────────────────────────
  const one = await merchant("only");
  await merchantSets(one, one.slugs.only, { status: "closed" });
  const toReopen = ok(await one.signIn());
  const dashboard = `/merchant/stores/${one.slugs.only}/dashboard`;
  assert.equal(toReopen.redirectTo, `${dashboard}/stores/manage`);
  const reopened = await send(
    "PUT",
    `/merchant/stores/${one.slugs.only}/status`,
    toReopen.accessToken,
    {
      status: "active",
    }
  );
  assert.equal(ok(reopened).status, "active", "he opens the store he closed");
  assert.equal(ok(await one.signIn()).redirectTo, dashboard);

  ok(await platformSets(one.slugs.only, "suspended", "مراجعة"));
  const stopped = ok(await one.signIn());
  assert.equal(stopped.redirectTo, `${dashboard}/settings/subscription`);
  ok(await request("/merchant/subscription", { token: stopped.accessToken }));
  const lifts = await send(
    "PUT",
    `/merchant/stores/${one.slugs.only}/status`,
    stopped.accessToken,
    {
      status: "active",
    }
  );
  assert.equal(lifts.payload.error.code, "STORE_SUSPENDED", "what the platform stopped is its own");

  console.log(JSON.stringify({ suite: "suspension-states", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
