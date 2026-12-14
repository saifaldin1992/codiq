/**
 * Ideas study ح-5 — the shopper's answer to the cookie bar, one per store. Kept in this browser
 * only: it is the shopper's choice about this device, and the server never needs it. Storage may
 * be blocked (private mode, a strict browser); then the bar simply asks again next visit.
 */
export type PixelConsent = "granted" | "denied";

const key = (slug: string) => `codiq.pixel-consent.${slug}`;

export function readPixelConsent(slug: string): PixelConsent | null {
  try {
    const value = window.localStorage.getItem(key(slug));
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

export function savePixelConsent(slug: string, value: PixelConsent) {
  try {
    window.localStorage.setItem(key(slug), value);
  } catch {
    /* the answer still holds for this page view */
  }
}

/** Forgets the answer, so the bar asks again — the shopper's way to change their mind. */
export function forgetPixelConsent(slug: string) {
  try {
    window.localStorage.removeItem(key(slug));
  } catch {
    /* nothing stored, nothing to forget */
  }
}
