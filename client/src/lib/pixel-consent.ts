/**
 * Ideas study ح-5 — the shopper's answer to the cookie bar, one per store. Kept in this browser
 * only: it is the shopper's choice about this device. Storage may be blocked (private mode, a
 * strict browser); then the bar simply asks again next visit.
 *
 * ق-570: a store whose server tells Meta of its orders asks for more, in more words. A yes said to
 * the shorter words is not that yes: the bar asks again, and until then no order is told. The yes
 * goes with each order, and with nothing else.
 */
export type PixelConsent = "granted" | "denied";

const key = (slug: string) => `codiq.pixel-consent.${slug}`;
/** Said to the words that name his orders. */
const WITH_ORDERS = "granted-orders";

function stored(slug: string): string | null {
  try {
    return window.localStorage.getItem(key(slug));
  } catch {
    return null;
  }
}

/** `orders`: this store tells Meta of its orders now, so the yes it needs is the longer one. */
export function readPixelConsent(slug: string, orders = false): PixelConsent | null {
  const value = stored(slug);
  if (value === "denied") return "denied";
  if (value === WITH_ORDERS) return "granted";
  return value === "granted" && !orders ? "granted" : null;
}

export function savePixelConsent(slug: string, value: PixelConsent, orders = false) {
  try {
    window.localStorage.setItem(key(slug), value === "granted" && orders ? WITH_ORDERS : value);
  } catch {
    /* the answer still holds for this page view */
  }
}

/** What an order's request says of it; nothing at all without that yes. */
export const adConsentHeader = (slug: string): Record<string, string> =>
  stored(slug) === WITH_ORDERS ? { "Codiq-Ad-Consent": "yes" } : {};

/** Forgets the answer, so the bar asks again — the shopper's way to change their mind. */
export function forgetPixelConsent(slug: string) {
  try {
    window.localStorage.removeItem(key(slug));
  } catch {
    /* nothing stored, nothing to forget */
  }
}
