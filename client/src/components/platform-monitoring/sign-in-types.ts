/** ق-529 — «الدخول والمحاولات» as the server answers it. */
export const GROUPS = ["all", "mine", "shops"] as const;
export type SignInGroup = (typeof GROUPS)[number];

export type TriedAccount = {
  accountKind: "platform_owner" | "platform_staff" | "merchant" | "staff";
  accountId: string | null;
  /** Null when what was typed is nobody's account. */
  name: string | null;
  email: string | null;
  isActive?: boolean;
  tries: number;
  blocked: boolean;
  lastAt: string;
  device: string | null;
};

export type OpenDevice = {
  id: string;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string | null;
  /** Null when it is the owner's own. */
  name: string | null;
  current: boolean;
};

export type SignInsView = {
  day: { tries: number; stopped: number; newDevices: number };
  accounts: TriedAccount[];
  devices: OpenDevice[];
};
