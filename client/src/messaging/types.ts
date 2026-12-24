/** Messaging (slice ر-أ) — the shapes the server answers. Cards are built by the server only. */
export type OrderCard = {
  type: "order";
  orderId: string;
  /** The server's own link to the order: the market's page, or the storefront's. */
  link: string;
  orderNumber: string;
  statusLabel: string;
  deliveryStage: string | null;
  /** The receipt code waits on the order's own page; a card, which both sides read, has none. */
  codeOnOrderPage?: boolean;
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
/** Put in the thread when a conversation closes; the buyer answers it with the rating form. */
type RatingCard = { type: "rating" };
export type MessageCard = OrderCard | TicketCard | ArticlesCard | QuickRepliesCard | RatingCard;

export type Message = {
  id: string;
  authorKind: "shopper" | "customer" | "merchant" | "staff" | "assistant" | "support";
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
  blocked: { by: "shopper" | "customer" | "store"; byMe: boolean } | null;
  store: { slug: string; name: string };
  customer?: { name: string; channel: "market" | "storefront" };
  closedAt: string | null;
  /** The buyer's rating of the current closing, once given. */
  rating: { score: number; resolved: boolean } | null;
  /** In a thread only: this side's unread mail is off. */
  muted?: boolean;
  /** In a buyer's thread only: «خلال ساعة» — measured from the store's own answers. */
  typicalReply?: string | null;
  /** Raised to Codiq's support: when, and when support finished with it. */
  escalation?: { at: string; resolvedAt: string | null } | null;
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
export type ServiceFigures = {
  typicalReplyMinutes: number | null;
  typicalReply: string | null;
  satisfaction: { ratings: number; average: number | null; resolvedShare: number | null };
};
export type InboxPayload = {
  conversations: Conversation[];
  unreadCount: number;
  /** The store's inbox only. */
  service?: ServiceFigures;
  nextCursor: string | null;
};
export type RatingInput = { score: number; resolved: boolean; comment?: string };
export type ReportInput = { reason: "abuse" | "spam" | "fraud" | "other"; note?: string };

/** What a thread screen can do — each side supplies its own URLs. */
export type ThreadApi = {
  load: (query: string) => Promise<ThreadPayload>;
  /** `after`: the last message on this screen; the answer brings everything written since it. */
  send: (input: { body?: string; action?: string; after?: string }) => Promise<{
    conversation: Conversation;
    messages: Message[];
  }>;
  remove: (messageId: string) => Promise<unknown>;
  block: (on: boolean) => Promise<{ conversation: Conversation }>;
  close: () => Promise<{ conversation: Conversation }>;
  mute: (muted: boolean) => Promise<{ muted: boolean }>;
  /** Report the other side's message to Codiq's moderators. */
  report: (messageId: string, input: ReportInput) => Promise<{ reported: boolean }>;
  /** Raise the conversation to Codiq's support. */
  escalate: (reason: string) => Promise<{ conversation: Conversation }>;
  /** The buyer's side only. */
  rate?: (input: RatingInput) => Promise<{ conversation: Conversation }>;
};

/** Who is looking: the market shopper, the storefront customer, or the store. */
export type ThreadSide = "shopper" | "customer" | "store";

export const AUTHOR_LABELS: Record<Message["authorKind"], string> = {
  shopper: "الزبون",
  customer: "الزبون",
  merchant: "المتجر",
  staff: "موظّف المتجر",
  assistant: "المساعد الآليّ",
  support: "دعم Codiq",
};

export const STATUS_LABELS: Record<Conversation["status"], string> = {
  open: "مع المساعد",
  waiting_store: "بانتظار المتجر",
  waiting_customer: "بانتظار الزبون",
  closed: "مغلقة",
};
