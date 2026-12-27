/** Shapes this screen reads from the server, kept beside it so the screen file stays readable. */
export type Day = { weekday: number; opensAt: string | null; closesAt: string | null };
type BadgeView = { code: string; title: string; earned: boolean; level: string | null };

export type Profile = {
  storeSlug: string;
  profile: {
    businessType: string | null;
    governorateKey: string | null;
    governorateName: string | null;
    districtId: number | null;
    districtName: string | null;
    latitude: number | null;
    longitude: number | null;
    pickupEnabled: boolean;
    logoUrl: string | null;
    coverUrl: string | null;
    openingHours: Day[];
  };
  listing: {
    status: "unlisted" | "pending" | "listed" | "rejected" | "delisted";
    statusAt: string | null;
    note: string | null;
    listedAt: string | null;
    /** Null while the market is hidden from visitors (ق-545). */
    marketPath: string | null;
    ready: boolean;
    items: { code: string; title: string; done: boolean }[];
  };
  reputation: {
    score: number | null;
    tierLabel: string | null;
    rating: number | null;
    ratingCount: number;
    completedOrders: number;
    medianResponseMinutes: number | null;
    cancelRate: number | null;
  };
  badges: BadgeView[];
};

/** The places a branch is chosen from. */
export type Geography = {
  governorates: { key: string; name: string; districts: { id: number; name: string }[] }[];
};
