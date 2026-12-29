/**
 * ق-322 — this browser's phone notifications, for the market, one store's app or the merchant.
 *
 * A place is where the person is signed in: its worker scope ("/market/", "/store/<slug>/" or
 * "/merchant/push/") and its API path. /push-sw.js is registered with that scope only, never "/"
 * (the till's).
 * Nothing here runs until the person presses the switch: no worker, no permission prompt.
 */
import { optional } from "@/lib/net";

type Call = <T>(url: string, init?: RequestInit) => Promise<T>;
export type PushPlace = { scope: string; api: string; call: Call };
export type PushState = { subscribed: boolean; marketing: boolean };
type PushKey = { enabled: boolean; publicKey: string | null };

const OFF: PushState = { subscribed: false, marketing: false };

export function pushSupported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** The server's switch: null when push is off there, or this browser cannot take it. */
export async function pushKey(): Promise<string | null> {
  return pushSupported() ? serverPushKey() : null;
}

/** The same, whatever this browser can do: null when push is off on the server. */
export async function serverPushKey(): Promise<string | null> {
  const key = await optional<PushKey>("/api/public/push/key");
  return key?.enabled ? key.publicKey : null;
}

async function currentSubscription(place: PushPlace) {
  const registration = await navigator.serviceWorker.getRegistration(place.scope);
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** Whether THIS browser is subscribed here — the server holds the answer per endpoint. */
export async function readPush(place: PushPlace): Promise<PushState> {
  const subscription = await currentSubscription(place);
  if (!subscription) return OFF;
  const query = `?endpoint=${encodeURIComponent(subscription.endpoint)}`;
  return place.call<PushState>(`${place.api}${query}`);
}

/** subscribe() needs an ACTIVE worker; a fresh registration is still installing. */
async function activeRegistration(scope: string) {
  const registration = await navigator.serviceWorker.register("/push-sw.js", { scope });
  const worker = registration.installing ?? registration.waiting;
  if (worker && !registration.active)
    await new Promise<void>((resolve) => {
      const settle = () => {
        if (worker.state === "activated" || worker.state === "redundant") resolve();
      };
      worker.addEventListener("statechange", settle);
      settle();
    });
  return registration;
}

function keyBytes(base64url: string) {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

export class PushDeniedError extends Error {}

/** Asks the browser once, then saves this browser on the server (marketing is his choice). */
export async function turnPushOn(place: PushPlace, publicKey: string, marketing: boolean) {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new PushDeniedError(permission);
  const registration = await activeRegistration(place.scope);
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(publicKey),
    }));
  return save(place, subscription, marketing);
}

function save(place: PushPlace, subscription: PushSubscription, marketing: boolean) {
  const { endpoint, keys } = subscription.toJSON();
  return place.call<PushState>(place.api, {
    method: "PUT",
    body: JSON.stringify({ endpoint, keys, marketing }),
  });
}

/** He said yes on this browser and the server no longer holds it: it is saved again. */
export async function keepPush(place: PushPlace) {
  if (!pushSupported()) return;
  const subscription = await currentSubscription(place);
  if (!subscription || (await readPush(place)).subscribed) return;
  await save(place, subscription, false);
}

/** The browser alone lets go, when the server cannot be told: its next push there is refused. */
export async function silenceHere(place: PushPlace) {
  await (await currentSubscription(place))?.unsubscribe();
}

/** Forgets this browser on the server first, then in the browser. */
export async function turnPushOff(place: PushPlace) {
  const subscription = await currentSubscription(place);
  if (!subscription) return OFF;
  const state = await place.call<PushState>(place.api, {
    method: "DELETE",
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  });
  await subscription.unsubscribe().catch(() => false);
  return state;
}
