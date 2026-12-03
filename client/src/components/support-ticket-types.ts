/** What the support side of a ticket reads from the API. */
export type Card = {
  id: string;
  number: number;
  typeLabel: string;
  subject: string | null;
  status: string;
  statusLabel: string;
  escalated: boolean;
  createdAt: string;
  updatedAt: string;
  order: { id: string; orderNumber: string };
  store: { slug: string; name: string };
};
type Detail = Card & {
  description: string;
  earlierComments?: boolean;
  comments: { id: string; authorKind: string; side: string; body: string; createdAt: string }[];
  attachments: { id: string; authorKind: string; contentType: string }[];
};
export type View = {
  ticket: Detail;
  order: {
    orderNumber: string;
    totalIqd: number;
    customerName: string;
    recipientPhone: string | null;
    status: string;
    items: { productName: string; quantity: number }[];
  };
  canReply: boolean;
};
