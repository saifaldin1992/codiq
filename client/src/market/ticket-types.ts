/** What the shopper's ticket screens read from the API. */
export type TicketCard = {
  id: string;
  number: number;
  typeLabel: string;
  subject: string | null;
  status: string;
  statusLabel: string;
  newReplies: boolean;
  updatedAt: string;
  order: { id: string; orderNumber: string };
  store: { slug: string; name: string };
};
export type TicketView = {
  ticket: TicketCard & {
    description: string;
    earlierComments?: boolean;
    comments: { id: string; side: "shopper" | "support"; body: string; createdAt: string }[];
    attachments: { id: string; authorKind: string }[];
  };
  canReply: boolean;
  replyHint: string | null;
  askResolved: boolean;
  canAttach: boolean;
};
export type Options = {
  types: { code: string; label: string }[];
  windowHours: number;
  attachmentsPerSide: number;
};
