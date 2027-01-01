/**
 * ق-570 — an order in the words Meta reads (its Conversions API). The purchase carries the order's
 * id as its event id, and so does the pixel in the customer's browser: Meta counts the two once.
 * His phone and mail go only as SHA-256, the form Meta asks for.
 */
import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { publicUrl } from "../../notifications/messaging-compliance.service.js";
import { storeUrlOf } from "../../services/storefront-seo.service.js";

/** What his browser said with the order (consent.ts reads it). */
export type BrowserTrace = { ip?: string; agent?: string; fbp?: string; fbc?: string };
export type MetaEvent = Record<string, unknown> & { event_name: string };

/** Meta refuses a whole message for one event older than seven days. */
const TOO_OLD_MS = 6.5 * 24 * 60 * 60 * 1000;

export const TOLD_OF = {
  toldAt: true,
  receivedAt: true,
  receiptToldAt: true,
  browser: true,
  order: {
    select: {
      id: true,
      orderNumber: true,
      createdAt: true,
      totalIqd: true,
      recipientPhone: true,
      customerEmail: true,
      items: { select: { productId: true } },
      store: { select: { slug: true, customDomain: true } },
    },
  },
} satisfies Prisma.MetaPurchaseSelect;
type Told = Prisma.MetaPurchaseGetPayload<{ select: typeof TOLD_OF }>;
type Order = Told["order"];

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const seconds = (at: Date) => Math.floor(at.getTime() / 1000);

function userData(order: Order, browser: BrowserTrace) {
  const phone = order.recipientPhone?.replace(/\D/g, "");
  const email = order.customerEmail?.trim().toLowerCase();
  return {
    ...(phone ? { ph: [sha256(phone)] } : {}),
    ...(email ? { em: [sha256(email)] } : {}),
    country: [sha256("iq")],
    client_ip_address: browser.ip,
    client_user_agent: browser.agent,
    fbp: browser.fbp,
    fbc: browser.fbc,
  };
}

/** Every product once, by the number the store's product file gives it (ق-569). */
const customData = (order: Order) => ({
  currency: "IQD",
  value: order.totalIqd,
  order_id: order.orderNumber,
  content_type: "product",
  content_ids: Array.from(new Set(order.items.map((item) => item.productId))),
});

function purchase(order: Order, browser: BrowserTrace): MetaEvent {
  return {
    event_name: "Purchase",
    event_id: order.id,
    event_time: seconds(order.createdAt),
    action_source: "website",
    event_source_url: `${storeUrlOf(order.store, publicUrl("/")?.slice(0, -1) ?? "")}/checkout`,
    user_data: userData(order, browser),
    custom_data: customData(order),
  };
}

/** Its own name, so that an order is never two purchases; it names the purchase it follows. */
function delivered(order: Order, browser: BrowserTrace, receivedAt: Date): MetaEvent {
  return {
    event_name: "OrderDelivered",
    event_id: `${order.id}-delivered`,
    event_time: seconds(receivedAt),
    action_source: "other",
    user_data: userData(order, browser),
    custom_data: customData(order),
    original_event_data: {
      event_name: "Purchase",
      event_id: order.id,
      event_time: seconds(order.createdAt),
      order_id: order.orderNumber,
    },
  };
}

/** What Meta has not been told of this order, and can still be. */
export function eventsFor(row: Told, now: Date): MetaEvent[] {
  const browser = (row.browser ?? {}) as BrowserTrace;
  const young = (at: Date) => now.getTime() - at.getTime() < TOO_OLD_MS;
  const events: MetaEvent[] = [];
  if (!row.toldAt && young(row.order.createdAt)) events.push(purchase(row.order, browser));
  if (row.receivedAt && !row.receiptToldAt && young(row.receivedAt))
    events.push(delivered(row.order, browser, row.receivedAt));
  return events;
}
