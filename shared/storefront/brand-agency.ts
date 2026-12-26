/** ق-538 — «وكيل معتمد»: the brand its paper names, and the last day that paper holds. */
export type AgencyBadge = { brandName: string; endsOn: string };

/** What the merchant's list says of a brand: the badge as it shows, and the last paper sent. */
export type BrandAgencyState = {
  badge: AgencyBadge | null;
  lastPaper: {
    brandName: string;
    endsOn: string;
    status: "pending" | "approved" | "rejected" | "withdrawn";
    note: string | null;
    sentAt: string;
  } | null;
};
