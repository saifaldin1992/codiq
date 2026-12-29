/**
 * Ideas study ل-1/ل-2 — what is waiting on the store right now, as numbers the dashboard
 * shows as dots in the menu and as «يحتاج متابعة» in the top bar. Each number is the same rule
 * as the screen it points to, so a dot never promises what the screen does not show:
 *
 *   orders   — «بحاجة لإجراء»: new and processing orders, and paid ones still owed codes (ق-432)
 *   unconfirmed — those of them whose customer has not said yes yet (ق-473)
 *   returns  — return requests still «requested»
 *   tickets  — support tickets on the store's turn (open, or in progress after the shopper wrote)
 *   messages — customer conversations with something unread by the store
 *   privacy  — shoppers who asked for their data to be deleted (ق-505)
 *   webhooks — his webhook addresses that were stopped (ق-568); there only when one is
 *
 * A number the viewer may not open is left out, not zeroed: a staff member without
 * `messages.reply` gets no messages key at all.
 */
import type { PermissionCode } from "../../auth/staff-permissions.js";
import { dbForStore } from "../../db/tenant-router.js";
import { needsAction, unconfirmed } from "../../services/orders/status-filter.js";
import { unreadCount } from "../messaging/access.js";

const STORE_TURN = ["open", "in_progress"];

type Attention = Partial<
  Record<
    "orders" | "unconfirmed" | "returns" | "tickets" | "messages" | "privacy" | "webhooks",
    number
  >
>;

export async function storeAttention(
  storeId: string,
  permissions: Set<PermissionCode>,
  isOwner: boolean
): Promise<Attention> {
  const db = await dbForStore(storeId);
  const seesOrders = permissions.has("orders.view");
  const settles = permissions.has("settings.manage");
  const [orders, unasked, returns, tickets, messages, privacy, stopped] = await Promise.all([
    seesOrders ? db.storeOrder.count({ where: { storeId, ...needsAction } }) : null,
    seesOrders ? db.storeOrder.count({ where: { storeId, ...unconfirmed } }) : null,
    seesOrders ? db.returnRequest.count({ where: { storeId, status: "requested" } }) : null,
    seesOrders ? db.supportTicket.count({ where: { storeId, status: { in: STORE_TURN } } }) : null,
    permissions.has("messages.reply") ? unreadCount({ side: "store", storeId }) : null,
    settles ? db.customerErasureRequest.count({ where: { storeId, closedAt: null } }) : null,
    isOwner ? db.storeWebhook.count({ where: { storeId, disabledAt: { not: null } } }) : 0,
  ]);
  const counts: Attention = {};
  if (orders !== null) counts.orders = orders;
  if (unasked !== null) counts.unconfirmed = unasked;
  if (returns !== null) counts.returns = returns;
  if (tickets !== null) counts.tickets = tickets;
  if (messages !== null) counts.messages = messages;
  if (privacy !== null) counts.privacy = privacy;
  if (stopped > 0) counts.webhooks = stopped;
  return counts;
}
