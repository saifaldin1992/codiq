/**
 * How a support ticket reads on every screen: its type and status labels, the card in a list,
 * and the full page with its conversation.
 */
import { dbForStore } from "../../db/tenant-router.js";

/** Pictures per side of one ticket. */
export const TICKET_ATTACHMENTS_PER_SIDE = 3;
/** How many comments a ticket's page carries: the newest ones. */
const TICKET_COMMENTS_SHOWN = 200;

export const TICKET_TYPES = [
  { code: "damaged", label: "منتج تالف" },
  { code: "missing_item", label: "منتج ناقص من الطلب" },
  { code: "wrong_item", label: "منتج غير الذي طلبته" },
  { code: "not_as_described", label: "لا يطابق الوصف" },
  { code: "late_delivery", label: "مشكلة في التوصيل" },
  { code: "payment", label: "مشكلة في الدفع أو المبلغ" },
  { code: "other", label: "مشكلة أخرى" },
] as const;
export type TicketType = (typeof TICKET_TYPES)[number]["code"];
type TicketStatus = "open" | "in_progress" | "awaiting_customer" | "resolved" | "closed";
export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  open: "فُتحت",
  in_progress: "قيد المعالجة",
  awaiting_customer: "بانتظار ردّك",
  resolved: "حُلّت",
  closed: "مغلقة",
};

const typeLabel = (code: string) =>
  TICKET_TYPES.find((entry) => entry.code === code)?.label ?? code;

export function cardOf(row: {
  id: string;
  number: number;
  type: string;
  subject: string | null;
  status: string;
  escalatedAt: Date | null;
  lastSupportAt: Date | null;
  shopperReadAt: Date;
  createdAt: Date;
  updatedAt: Date;
  order: { id: string; orderNumber: string };
  store: { slug: string; name: string };
}) {
  return {
    id: row.id,
    number: row.number,
    type: row.type,
    typeLabel: typeLabel(row.type),
    subject: row.subject,
    status: row.status,
    statusLabel: TICKET_STATUS_LABELS[row.status as TicketStatus] ?? row.status,
    escalated: Boolean(row.escalatedAt),
    newReplies: Boolean(row.lastSupportAt && row.lastSupportAt > row.shopperReadAt),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    order: row.order,
    store: row.store,
  };
}
export const CARD_SELECT = {
  id: true,
  number: true,
  type: true,
  subject: true,
  status: true,
  escalatedAt: true,
  lastSupportAt: true,
  shopperReadAt: true,
  createdAt: true,
  updatedAt: true,
  order: { select: { id: true, orderNumber: true } },
  store: { select: { slug: true, name: true } },
} as const;

export async function ticketDetail(ticketId: string, storeId: string) {
  const ticket = await (
    await dbForStore(storeId)
  ).supportTicket.findUniqueOrThrow({
    where: { id: ticketId },
    select: {
      ...CARD_SELECT,
      description: true,
      resolvedAt: true,
      closedAt: true,
      comments: {
        // The NEWEST two hundred, shown oldest first. Taking the first two hundred in ascending
        // order froze a long ticket at its 200th comment: every later reply never reached a screen.
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: TICKET_COMMENTS_SHOWN,
        select: { id: true, authorKind: true, body: true, createdAt: true },
      },
      attachments: {
        orderBy: { createdAt: "asc" },
        take: 2 * TICKET_ATTACHMENTS_PER_SIDE,
        select: { id: true, authorKind: true, contentType: true, byteSize: true, createdAt: true },
      },
    },
  });
  return {
    ...cardOf(ticket),
    description: ticket.description,
    resolvedAt: ticket.resolvedAt,
    closedAt: ticket.closedAt,
    comments: ticket.comments
      .slice()
      .reverse()
      .map((comment) => ({
        ...comment,
        side: comment.authorKind === "shopper" ? "shopper" : "support",
      })),
    /** Older comments exist beyond the ones shown. */
    earlierComments: ticket.comments.length === TICKET_COMMENTS_SHOWN,
    attachments: ticket.attachments,
  };
}
