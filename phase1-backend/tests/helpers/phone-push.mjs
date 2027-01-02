/**
 * ق-322, ق-566 — a browser's push, for the browser suites. Headless Chromium has no push service
 * to reach, so PushManager.subscribe is stood in by a subscription to an FCM-shaped endpoint; the
 * worker, the permission and the API are real.
 */
import { generateKeyPairSync, randomBytes } from "node:crypto";

/** A browser's real-looking keys: an uncompressed P-256 point and 16 random bytes. */
export function browserKeys() {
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
export function fakePushManager({ keys, prefix }) {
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

/** A push straight into the worker of `scope` (DevTools), and the notification it put up. */
export async function deliverAndRead(page, origin, scope, message) {
  const cdp = await page.context().newCDPSession(page);
  const registered = new Promise((resolve) =>
    cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
      const found = registrations.find((r) => r.scopeURL === `${origin}${scope}`);
      if (found) resolve(found.registrationId);
    })
  );
  await cdp.send("ServiceWorker.enable");
  const registrationId = await registered;
  const data = JSON.stringify(message);
  await cdp.send("ServiceWorker.deliverPushMessage", { origin, registrationId, data });
  return page.evaluate(async (at) => {
    const registration = await navigator.serviceWorker.getRegistration(at);
    for (let tries = 0; tries < 50; tries += 1) {
      const [shown] = await registration.getNotifications();
      if (shown)
        return { title: shown.title, body: shown.body, tag: shown.tag, url: shown.data?.url };
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return null;
  }, scope);
}

/** The workers this page has: each one's scope and its file. */
export const workersOf = (page) =>
  page.evaluate(async () =>
    (await navigator.serviceWorker.getRegistrations()).map((r) => [
      new URL(r.scope).pathname,
      (r.active ?? r.waiting ?? r.installing)?.scriptURL,
    ])
  );
