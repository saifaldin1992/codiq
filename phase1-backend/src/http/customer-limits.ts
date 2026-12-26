/**
 * ق-417 — the budgets on the customer's own doors: signing up, signing in, ordering.
 *
 * A mobile network puts a neighbourhood behind one address, so the tight budget is the PERSON's —
 * the phone he types, his account — and the address carries only a wide ceiling, the wall that a
 * script which changes phones on every request meets. No honest crowd reaches it.
 */
import type { Request } from "express";
import { normalizeIraqiMobile } from "../auth/identity.js";
import {
  consumeStorefrontRateLimit,
  refundStorefrontRateLimit,
} from "../services/storefront/rate-limit.js";
import { clientIp } from "./client-ip.js";
import { limitStorefrontWriteWithAddressCeiling } from "./shared.js";

const WINDOW_MS = 10 * 60 * 1000;
/** Sign-ups and look-ups from one address, per store (or for the whole market). */
export const ADDRESS_CEILING = 300;
/** ق-459: orders from one address, per store. Each holds stock until the merchant answers it. */
const ORDER_CEILING = 150;
const ORDERS_OF_ONE_PERSON = 12;
/** WRONG passwords from one address: a right one gives its attempt back. */
const SIGN_IN_ADDRESS_CEILING = 120;
const SIGN_IN_PHONE_LIMIT = 12;

/** One person, however he writes his number; what is not a number is its own key. */
export function phoneKey(raw: unknown): string {
  try {
    return normalizeIraqiMobile(raw);
  } catch {
    return `raw:${String(raw ?? "").slice(0, 40)}`;
  }
}

/** His own budget, by phone, under the address's ceiling. `place` is a store, or "market". */
export async function limitByPhone(
  request: Request,
  input: { scope: string; place: string; phone: unknown; limit: number; windowMs?: number }
) {
  const { scope, place, phone, limit, windowMs = WINDOW_MS } = input;
  await consumeStorefrontRateLimit({
    scope: `${scope}_addr`,
    rawKey: `${place}:${clientIp(request)}`,
    limit: ADDRESS_CEILING,
    windowMs,
  });
  await consumeStorefrontRateLimit({
    scope,
    rawKey: `${place}:${phoneKey(phone)}`,
    limit,
    windowMs,
  });
}

/**
 * Password guesses: twelve per phone from one address, and the address's own ceiling over all the
 * phones it tries. The phone alone is not a key — a stranger could shut a known number out of its
 * own account. Answers the refund, called when the password was right.
 */
export async function limitSignIn(request: Request, scope: string, place: string, phone: unknown) {
  const address = `${place}:${clientIp(request)}`;
  const keys = [
    { scope: `${scope}_addr`, rawKey: address, limit: SIGN_IN_ADDRESS_CEILING },
    { scope, rawKey: `${address}:${phoneKey(phone)}`, limit: SIGN_IN_PHONE_LIMIT },
  ];
  for (const key of keys) await consumeStorefrontRateLimit({ ...key, windowMs: WINDOW_MS });
  return async () => {
    for (const { scope: name, rawKey } of keys)
      await refundStorefrontRateLimit({ scope: name, rawKey });
  };
}

/** Codes (ق-515): each message costs, so an address asks for few; reading one back only reads. */
export async function limitCodes(request: Request, scope: string, work: "send" | "read") {
  await consumeStorefrontRateLimit({
    scope: `${scope}_addr`,
    rawKey: `${request.params.storeSlug}:${clientIp(request)}`,
    limit: work === "send" ? 40 : ADDRESS_CEILING,
    windowMs: 60 * 60 * 1000,
  });
}

/** The person's own budget and the address's wide wall; a first visit has no name yet. */
export async function limitPerson(
  request: Request,
  scope: string,
  person: string | undefined,
  limit: number
) {
  await limitStorefrontWriteWithAddressCeiling(request, scope, person, limit, ADDRESS_CEILING);
}

/** An order: the person's own budget, and the narrower wall over everyone at his address. */
export async function limitOrders(request: Request, scope: string, person: string) {
  const own = ORDERS_OF_ONE_PERSON;
  await limitStorefrontWriteWithAddressCeiling(request, scope, person, own, ORDER_CEILING);
}
