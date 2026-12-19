/**
 * ق-331 — what a store's webhook can be told. Thin on purpose (the «thin event» Stripe
 * recommends): ids, the order number, the status and the total — never the buyer's name, phone
 * or address. A receiver that needs more asks for it with the store's API key (ق-323), so what
 * reaches a URL is no more than what the key that reads it may see.
 */
export const WEBHOOK_EVENTS = [
  "order.created",
  "order.status_changed",
  "customer.registered",
] as const;

/** Sent only by «أرسل تجربة»; never subscribed to. */
export const PING_EVENT = "ping";
