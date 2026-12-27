/** Shapes this screen reads from the server, kept beside it so the screen file stays readable. */
export type Status = "pending" | "listed" | "rejected" | "delisted";

export type Row = {
  id: string;
  slug: string;
  name: string;
  businessType: string | null;
  logoUrl: string | null;
  location: string | null;
  merchantName: string | null;
  businessName: string;
  activeProducts: number;
  /** Of those: without a picture, and sharing a name with another of the store. */
  productFlags: { bare: number; twins: number };
  status: Status;
  statusAt: string | null;
  note: string | null;
  verified: boolean;
  isBrand: boolean;
  boostedUntil: string | null;
  ambassadorUntil: string | null;
  score: number | null;
  tier: string | null;
  completedOrders: number;
};
