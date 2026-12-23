/**
 * ق-473 — «أكّد ويه الزبون»: what came of asking the customer about an order they placed. A mark
 * is the store's own note on the order: it moves nothing, and the customer never sees it.
 */
export const CONTACT_MARKS = ["confirmed", "no_answer", "postponed"] as const;
export type ContactMark = (typeof CONTACT_MARKS)[number];

/**
 * The orders that wait for the customer's word: placed by the customer (in the store or the
 * market), and not being packed yet. What the store wrote itself, an exchange it approved and a
 * sale at the till were agreed on already.
 */
export const ASKED_SOURCE = "storefront";
export const ASKED_STATUSES: readonly string[] = ["new", "processing"];
