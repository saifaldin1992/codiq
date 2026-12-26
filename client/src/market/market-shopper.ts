/**
 * The signed-in market shopper, shared by every screen: read once from
 * /api/market/me, updated in place on sign-in, profile edits and sign-out.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { marketErrorText } from "./market-error";
import { exchange, type RequestOptions } from "@/lib/net";
import type { Refused } from "./market-api";

export type Shopper = {
  id: string;
  publicId: string;
  phone: string;
  fullName: string | null;
  email: string | null;
  /** False until the link in the confirmation mail is opened; buying waits for it. */
  emailVerified: boolean;
  /** ق-515: buying waits for a code to his number, and the address is his own affair. */
  codesByPhone: boolean;
  /** False for an account the partner app opened: it signs in from there. */
  hasPassword: boolean;
  gender: "male" | "female" | null;
  interests: number[];
  avatarUrl: string | null;
  memberSince: string;
};
type State = {
  status: "loading" | "signed-out" | "signed-in";
  shopper: Shopper | null;
  /** ق-518: a code can reach a number, so signing up asks for no address. */
  codesByPhone: boolean;
};

let state: State = { status: "loading", shopper: null, codesByPhone: false };
let requested = false;
const listeners = new Set<(next: State) => void>();

function publish(next: State) {
  state = next;
  listeners.forEach((listener) => listener(state));
}

/** The state on screen now (tests, and code outside React). */
export const shopperNow = () => state;

export function setShopper(shopper: Shopper | null) {
  const codesByPhone = shopper?.codesByPhone ?? state.codesByPhone;
  publish({ status: shopper ? "signed-in" : "signed-out", shopper, codesByPhone });
}

/**
 * Only the server's «no session» signs him out. A dropped connection or a 5xx is tried again
 * (still «loading»); if it keeps failing he is shown the door, and the next screen asks again.
 */
export async function loadShopper(attempt = 0): Promise<void> {
  try {
    const answer = await exchange<{ shopper?: Shopper; codesByPhone?: boolean } | null>(
      "/api/market/me",
      {
        background: attempt < 2, // the last try is the one the page is left without
      }
    );
    if (answer.status < 500) {
      state = { ...state, codesByPhone: answer.payload?.codesByPhone ?? state.codesByPhone };
      setShopper((answer.ok && answer.payload?.shopper) || null);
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

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
/** For the door itself: it is drawn after the session was read or was not, and asks no more. */
export const useCodesByPhone = () => useSyncExternalStore(subscribe, () => state.codesByPhone);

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
export async function accountCall<T>(url: string, init?: RequestOptions): Promise<T> {
  const { ok, status, payload } = await exchange<T>(url, {
    ...init,
    headers:
      init?.body instanceof FormData
        ? init.headers
        : { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  if (ok) return payload;
  if (status === 401) setShopper(null);
  const refusal = (payload as Refused)?.error;
  throw Object.assign(new Error(marketErrorText(refusal?.code, refusal?.message)), {
    code: refusal?.code,
    status,
    details: refusal,
  });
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
