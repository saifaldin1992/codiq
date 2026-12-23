/**
 * The signed-in market shopper, shared by every screen: read once from
 * /api/market/me, updated in place on sign-in, profile edits and sign-out.
 */
import { useEffect, useState } from "react";
import { marketErrorText } from "./market-error";
import { marketFetch, NETWORK_TEXT } from "./market-api";

export type Shopper = {
  id: string;
  publicId: string;
  phone: string;
  fullName: string | null;
  email: string | null;
  /** False until the link in the confirmation mail is opened; buying waits for it. */
  emailVerified: boolean;
  /** False for an account the partner app opened: it signs in from there. */
  hasPassword: boolean;
  gender: "male" | "female" | null;
  interests: number[];
  avatarUrl: string | null;
  memberSince: string;
};
type State = { status: "loading" | "signed-out" | "signed-in"; shopper: Shopper | null };

let state: State = { status: "loading", shopper: null };
let requested = false;
const listeners = new Set<(next: State) => void>();

function publish(next: State) {
  state = next;
  listeners.forEach((listener) => listener(state));
}

/** The state on screen now (tests, and code outside React). */
export const shopperNow = () => state;

export function setShopper(shopper: Shopper | null) {
  publish(shopper ? { status: "signed-in", shopper } : { status: "signed-out", shopper: null });
}

/**
 * Only the server's «no session» signs him out. A dropped connection or a 5xx is tried again
 * (still «loading»); if it keeps failing he is shown the door, and the next screen asks again.
 */
export async function loadShopper(attempt = 0): Promise<void> {
  try {
    const response = await fetch("/api/market/me", { credentials: "same-origin" });
    if (response.status < 500) {
      setShopper(response.ok ? ((await response.json()).shopper ?? null) : null);
      return;
    }
  } catch {
    // retried below
  }
  if (attempt < 2) {
    await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    return loadShopper(attempt + 1);
  }
  requested = false;
  setShopper(null);
}

function readSessionOnce() {
  if (requested) return;
  requested = true;
  void loadShopper();
}

export function useShopper(): State {
  const [current, setCurrent] = useState<State>(state);
  useEffect(() => {
    listeners.add(setCurrent);
    readSessionOnce();
    setCurrent(state);
    return () => {
      listeners.delete(setCurrent);
    };
  }, []);
  return current;
}

/** The shopper once the session has been read; at once when it already was. */
function settledShopper(): Promise<Shopper | null> {
  if (state.status !== "loading") return Promise.resolve(state.shopper);
  readSessionOnce();
  return new Promise((resolve) => {
    const listener = (next: State) => {
      if (next.status === "loading") return;
      listeners.delete(listener);
      resolve(next.shopper);
    };
    listeners.add(listener);
  });
}

/**
 * For a tap that needs an account: true when he is signed in, otherwise he is taken to the door.
 * A tap can come before the session is read; «not known yet» is not «signed out» (ق-375).
 */
export async function shopperOrSignIn(navigate: (path: string) => void): Promise<boolean> {
  if (await settledShopper()) return true;
  navigate("/account");
  return false;
}

/**
 * The one write helper for the account screens: JSON, same-origin, the server's Arabic message on
 * failure.
 */
export async function accountCall<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await marketFetch(url, {
    credentials: "same-origin",
    ...init,
    headers:
      init?.body instanceof FormData
        ? init.headers
        : { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = await response.json().catch(() => null);
  if (response.status === 401) setShopper(null);
  if (!response.ok)
    throw Object.assign(
      new Error(body ? marketErrorText(body.error?.code, body.error?.message) : NETWORK_TEXT),
      {
        code: body?.error?.code as string | undefined,
        status: response.status,
        details: body?.error,
      }
    );
  return body as T;
}

export async function signOut() {
  await accountCall("/api/market/auth/logout", { method: "POST" }).catch(() => undefined);
  setShopper(null);
}

/** «0770 123 4567» for an Iraqi E.164 number; anything else unchanged. */
export function displayPhone(e164: string) {
  const match = /^\+964(7\d{2})(\d{3})(\d{4})$/.exec(e164);
  return match ? `0${match[1]} ${match[2]} ${match[3]}` : e164;
}
