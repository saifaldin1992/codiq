/**
 * ق-322 in a real browser — «إشعارات على هذا الهاتف».
 *
 *   market: the card waits under «الإشعارات»; the switch asks the browser, registers /push-sw.js
 *   scoped to /market/ (never "/", the till's), and saves this browser with «والعروض أيضاً» as
 *   ticked; a reload reads it back; unticking saves; «أوقف» forgets it on both sides.
 *   store: a store's customer finds the same switch on «تفضيلاتي», scoped to that store.
 *   off: with no keys on the server the card is not shown at all.
 *
 * Headless Chromium has no push service to reach, so PushManager.subscribe is stood in by a
 * subscription to an FCM-shaped endpoint; the worker, the permission and the API are real.
 */
import assert from "node:assert/strict";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { generateVAPIDKeys } from "web-push";
import { killTree } from "./helpers/child-process.mjs";
import { phoneBrowser, merchantWithStore } from "./helpers/browser-session.mjs";
import { signInThroughUi } from "./helpers/market-shopper.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `pushui${Date.now().toString(36)}`;
const phone = `077${String(Date.now()).slice(-8)}`;
const { dbUrl, prisma } = await testDatabase();
const vapid = generateVAPIDKeys();
const keyed = {
  CODIQ_VAPID_PUBLIC_KEY: vapid.publicKey,
  CODIQ_VAPID_PRIVATE_KEY: vapid.privateKey,
};
const { web, base } = startWebServer({ port: 3291, dbUrl, env: keyed });
const bare = startWebServer({ port: 3292, dbUrl });

/** A browser's real-looking keys: an uncompressed P-256 point and 16 random bytes. */
function browserKeys() {
  const { publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const jwk = publicKey.export({ format: "jwk" });
  const point = Buffer.concat([
    Buffer.from([4]),
    Buffer.from(jwk.x, "base64url"),
    Buffer.from(jwk.y, "base64url"),
  ]);
  return { p256dh: point.toString("base64url"), auth: randomBytes(16).toString("base64url") };
}

/** The stand-in subscription, kept in localStorage per scope so a reload still finds it. */
function fakePushManager({ keys, prefix }) {
  const storeKey = (scope) => `fake-push:${scope}`;
  const make = (scope, endpoint) => ({
    endpoint,
    toJSON: () => ({ endpoint, keys }),
    unsubscribe: async () => (localStorage.removeItem(storeKey(scope)), true),
  });
  const scopeOf = (manager) => manager.__scope;
  const original = Object.getOwnPropertyDescriptor(
    ServiceWorkerRegistration.prototype,
    "pushManager"
  );
  Object.defineProperty(ServiceWorkerRegistration.prototype, "pushManager", {
    get() {
      const manager = original.get.call(this);
      manager.__scope = new URL(this.scope).pathname;
      return manager;
    },
  });
  PushManager.prototype.getSubscription = async function () {
    const endpoint = localStorage.getItem(storeKey(scopeOf(this)));
    return endpoint ? make(scopeOf(this), endpoint) : null;
  };
  PushManager.prototype.subscribe = async function (options) {
    if (!(options.applicationServerKey instanceof Uint8Array)) throw new Error("no key");
    if (options.applicationServerKey.length !== 65) throw new Error("bad key");
    const endpoint = `${prefix}${encodeURIComponent(scopeOf(this))}`;
    localStorage.setItem(storeKey(scopeOf(this)), endpoint);
    return make(scopeOf(this), endpoint);
  };
}

/** A push straight into the worker (DevTools), and the notification it put up. */
async function deliverAndRead(page, origin) {
  const cdp = await page.context().newCDPSession(page);
  const registered = new Promise((resolve) =>
    cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
      const found = registrations.find((r) => r.scopeURL === `${origin}/market/`);
      if (found) resolve(found.registrationId);
    })
  );
  await cdp.send("ServiceWorker.enable");
  const registrationId = await registered;
  const data = JSON.stringify({
    title: "متجر",
    body: "طلبك 1001: تم القبول",
    url: "/market/orders/x",
    tag: "order-x",
  });
  await cdp.send("ServiceWorker.deliverPushMessage", { origin, registrationId, data });
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration("/market/");
    for (let tries = 0; tries < 50; tries += 1) {
      const [shown] = await registration.getNotifications();
      if (shown)
        return { title: shown.title, body: shown.body, tag: shown.tag, url: shown.data?.url };
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return null;
  });
}

const prefix = `https://fcm.googleapis.com/fcm/send/${runId}-`;
const rows = () =>
  prisma.pushSubscription.findMany({ where: { endpoint: { startsWith: prefix } } });

let browser;
const summary = {};
try {
  await Promise.all([waitUntilUp(`${base}/api/health`), waitUntilUp(`${bare.base}/api/health`)]);
  const opened = await phoneBrowser({ fullBrowser: true });
  browser = opened.browser;
  const { phone: phonePage, errors } = opened;
  const keys = browserKeys();

  // ── market ──────────────────────────────────────────────────────────────────
  const page = await phonePage("shopper");
  await page.context().grantPermissions(["notifications"], { origin: base });
  await page.addInitScript(fakePushManager, { keys, prefix });
  await page.goto(`${base}/market/notifications`);
  const shopper = await signInThroughUi(page, prisma, phone);
  await page.getByTestId("market-notifications").waitFor();
  const card = page.getByTestId("push-card");
  await card.waitFor();
  await card.getByTestId("push-marketing").check();
  await card.getByTestId("push-switch").click();
  await card.getByText("الإشعارات مفعّلة على هذا الهاتف.").waitFor();
  let [row] = await rows();
  assert.equal(row?.shopperId, shopper.id, "saved for this shopper");
  assert.equal(row.marketing, true, "offers too, as ticked");
  assert.equal(row.p256dh, keys.p256dh);
  const scopes = await page.evaluate(async () =>
    (await navigator.serviceWorker.getRegistrations()).map((r) => [
      new URL(r.scope).pathname,
      (r.active ?? r.waiting ?? r.installing)?.scriptURL,
    ])
  );
  assert.deepEqual(scopes, [["/market/", `${base}/push-sw.js`]], "narrow scope, never '/'");
  summary.marketOn = true;
  summary.shown = await deliverAndRead(page, base);
  assert.deepEqual(summary.shown, {
    title: "متجر",
    body: "طلبك 1001: تم القبول",
    tag: "order-x",
    url: "/market/orders/x",
  });

  await page.reload();
  await card.getByText("أوقف الإشعارات").waitFor();
  assert.equal(await card.getByTestId("push-marketing").isChecked(), true, "read back");
  await card.getByTestId("push-marketing").uncheck();
  await card.getByText("الإشعارات مفعّلة على هذا الهاتف.").waitFor();
  [row] = await rows();
  assert.equal(row.marketing, false, "offers taken back");
  await card.getByTestId("push-switch").click();
  await card.getByText("أوقفت الإشعارات على هذا الهاتف.").waitFor();
  assert.equal((await rows()).length, 0, "forgotten on the server");
  await card.getByText("فعّل الإشعارات").waitFor();
  summary.marketOff = true;

  // ── a store's own customer ─────────────────────────────────────────────────
  const { store } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now() + 7).slice(-9)}`,
  });
  const front = await phonePage("customer");
  await front.context().grantPermissions(["notifications"], { origin: base });
  await front.addInitScript(fakePushManager, { keys: browserKeys(), prefix });
  const signUp = await front
    .context()
    .request.fetch(`${base}/api/store/${store.slug}/account/register`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      data: {
        phone: `+9647${String(Date.now()).slice(-9)}`,
        email: `${runId}.customer@codiq.test`,
        password: "FrontCustomerPass2026!",
        fullName: "زبون الواجهة",
      },
    });
  assert.equal(signUp.status(), 201, await signUp.text());
  await front.goto(`${base}/store/${store.slug}/account/preferences`);
  await front.getByTestId("customer-preferences").waitFor();
  await front.getByTestId("push-switch").click();
  await front.getByText("الإشعارات مفعّلة على هذا الهاتف.").waitFor();
  [row] = await rows();
  assert.equal(row?.storeId, store.id, "this store's customer");
  assert.ok(row.customerId && !row.shopperId);
  assert.equal(row.marketing, false, "offers stay off unless ticked");
  assert.equal(row.endpoint, `${prefix}${encodeURIComponent(`/store/${store.slug}/`)}`);
  summary.storeOn = true;

  // ── a server without keys shows nothing ────────────────────────────────────
  const off = await phonePage("off");
  await off.goto(`${bare.base}/market/notifications`);
  await signInThroughUi(off, prisma, phone);
  await off.getByTestId("market-notifications").waitFor();
  await off.waitForLoadState("networkidle");
  assert.equal(await off.getByTestId("push-card").count(), 0, "no card when push is off");
  summary.offHidden = true;

  assert.deepEqual(errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "push-browser", ok: true, summary }, null, 2));
} finally {
  await browser?.close();
  await prisma.pushSubscription
    .deleteMany({ where: { endpoint: { startsWith: prefix } } })
    .catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
  await killTree(bare.web);
}
