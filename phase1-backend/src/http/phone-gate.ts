/**
 * ق-515 — the browser's side of a confirmed number: a random token in a cookie that only this
 * store's pages send, and what a store's checkout doors ask about it before an order.
 */
import crypto from "node:crypto";
import type { Request, Response } from "express";
import { config } from "../config.js";
import { numberProven, type Orderer } from "../services/customer-proof.js";
import { keepDevice } from "../services/phone-codes/devices.js";
import { phoneCheckFor } from "../services/phone-codes/order-check.js";
import { clientIp } from "./client-ip.js";
import { readCookie } from "./session-cookie.js";
import { storefrontCookiePath } from "./shared.js";

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const cookieName = (storeSlug: string) => `codiq_device_${storeSlug}`;

export const deviceToken = (request: Request) =>
  readCookie(request, cookieName(request.params.storeSlug));

/** Remembers the device that just read the code back. */
export async function rememberDevice(
  request: Request,
  response: Response,
  { storeId, phone }: { storeId: string; phone: string }
) {
  const token = deviceToken(request) ?? crypto.randomBytes(32).toString("base64url");
  await keepDevice(storeId, phone, token);
  const { storeSlug } = request.params;
  response.cookie(cookieName(storeSlug), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.cookieSecure,
    path: storefrontCookiePath(storeSlug),
    maxAge: YEAR_MS,
  });
}

/** One press of «أكّد الطلب»: its key, and what is known of the number. Refuses with 428. */
export async function orderingPress(
  request: Request,
  store: { id: string },
  customer: { id: string; phoneNormalized: string | null },
  orderer: Orderer
) {
  const idempotencyKey = request.header("idempotency-key");
  const device = deviceToken(request);
  const phoneResult = await phoneCheckFor({
    ...{ store, customer, device, idempotencyKey },
    address: clientIp(request),
  });
  if (phoneResult === "confirmed") await numberProven(store.id, customer.id, orderer);
  return { idempotencyKey, phoneResult };
}
