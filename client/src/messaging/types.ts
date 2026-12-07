/** Messaging (slice ر-أ) — the shapes the server answers. Cards are built by the server only. */
export type OrderCard = {
  type: "order";
  orderId: string;
  orderNumber: string;
  statusLabel: string;
  deliveryStage: string | null;
  handoverCode: string | null;
  totalIqd: number;
  canCancel: boolean;
};
export type TicketCard = {
  type: "ticket";
  orderId: string;
  orderNumber: string;
  allowed: boolean;
  reason: string | null;
  ticketId: string | null;
};
type ArticlesCard = {
  type: "articles";
  items: { id: string; question: string; answer: string; section: { title: string } }[];
};
type QuickRepliesCard = {
  type: "quick_replies";
  options: { action: string; label: string }[];
};
export type MessageCard = OrderCard | TicketCard | ArticlesCard | QuickRepliesCard;

export type Message = {
  id: string;
  authorKind: "shopper" | "merchant" | "staff" | "assistant";
  mine: boolean;
  kind: "text" | "card" | "system";
  body: string;
  card: MessageCard | null;
  deleted: boolean;
  createdAt: string;
};

export type Conversation = {
  id: string;
  status: "open" | "waiting_store" | "waiting_customer" | "closed";
  assistantActive: boolean;
  blocked: { by: "shopper" | "store"; byMe: boolean } | null;
  store: { slug: string; name: string };
  customer?: { name: string };
  orderId: string | null;
  unread: boolean;
  lastMessageAt: string;
  lastMessage?: Message | null;
};

export type ThreadPayload = {
  conversation: Conversation;
  messages: Message[];
  nextCursor: string | null;
};
export type InboxPayload = {
  conversations: Conversation[];
  unreadCount: number;
  nextCursor: string | null;
};

/** What a thread screen can do — each side supplies its own URLs. */
export type ThreadApi = {
  load: (query: string) => Promise<ThreadPayload>;
  send: (input: { body?: string; action?: string }) => Promise<{ messages: Message[] }>;
  remove: (messageId: string) => Promise<unknown>;
  block: (on: boolean) => Promise<{ conversation: Conversation }>;
};

export const AUTHOR_LABELS: Record<Message["authorKind"], string> = {
  shopper: "الزبون",
  merchant: "المتجر",
  staff: "موظّف المتجر",
  assistant: "المساعد الآليّ",
};

export const STATUS_LABELS: Record<Conversation["status"], string> = {
  open: "مع المساعد",
  waiting_store: "بانتظار المتجر",
  waiting_customer: "بانتظار الزبون",
  closed: "مغلقة",
};
