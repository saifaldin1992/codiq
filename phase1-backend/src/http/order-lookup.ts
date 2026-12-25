/**
 * An order number and its phone, from a visitor with no session: «أين طلبي؟» and «احذف بياناتي»
 * (ق-505). One budget for both, so the second page is not a second set of guesses.
 */
import type { Request } from "express";
import {
  ORDER_TRACK_IP_RATE_LIMIT,
  ORDER_TRACK_RATE_LIMIT,
  orderTrackingQuery,
} from "../services/order-tracking.service.js";
import { clientIp } from "./client-ip.js";
import { limitStorefrontWrite } from "./shared.js";

export async function orderLookup(request: Request) {
  // The address first: a body with nothing in it is counted too, and changing the phone does not
  // buy more tries against one order number.
  const from = `ip:${clientIp(request)}`;
  await limitStorefrontWrite(request, "order_track_ip", from, ORDER_TRACK_IP_RATE_LIMIT);
  const query = orderTrackingQuery(request.body ?? {});
  // Then the phone (the slug is added and the whole key hashed).
  await limitStorefrontWrite(request, "order_track", query.rateLimitKey, ORDER_TRACK_RATE_LIMIT);
  return query;
}
