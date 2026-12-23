/**
 * ق-481 — who can read what the store writes to him: a buyer with an account, of the store's own
 * or of the market. The order's page offers the message by this rule, and messaging sends by it.
 */
export const BUYER_ACCOUNT = { isGuest: true, shopperId: true, erasedAt: true } as const;

type Buyer = { isGuest: boolean; shopperId: string | null; erasedAt: Date | null };

export const hasAccount = (buyer: Buyer) =>
  !buyer.erasedAt && (buyer.shopperId !== null || !buyer.isGuest);
