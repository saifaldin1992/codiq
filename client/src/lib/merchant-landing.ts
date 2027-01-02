/**
 * ق-566 — a link to one order, opened by a merchant who is not signed in: the login page carries
 * the address and opens it after he signs in. Only an order's own address is carried.
 */
const ONE_ORDER = /^\/merchant\/[a-z0-9/-]*dashboard\/orders\/[0-9a-f-]{36}$/;

export const signInFor = (location: string) =>
  ONE_ORDER.test(location)
    ? `/merchant/login?to=${encodeURIComponent(location)}`
    : "/merchant/login";

/** Where he lands: the order he came for, or the server's own answer. */
export function landingAfterSignIn(answer: string) {
  const asked = new URLSearchParams(window.location.search).get("to") ?? "";
  return window.location.pathname === "/merchant/login" && ONE_ORDER.test(asked) ? asked : answer;
}
