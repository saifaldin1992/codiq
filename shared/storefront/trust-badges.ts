/**
 * Ideas study م-5 — the trust strip on a storefront: the merchant picks which of
 * these promises his shop makes, and the shopper sees them above the footer.
 * Keys only; the words are `trustBadge.<key>` in the client catalog. The
 * migration's CHECK repeats this list.
 */
export const TRUST_BADGES = ["cod", "returns", "original", "nationwide"] as const;
export type TrustBadge = (typeof TRUST_BADGES)[number];
