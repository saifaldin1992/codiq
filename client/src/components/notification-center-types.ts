/** The notification centre's shapes — split from NotificationCenter.tsx, which is over its size. */
export type Preferences = { orderStatusChanged: boolean; lowStock: boolean };
export const PREFERENCES = ["orderStatusChanged", "lowStock"] as const;
export type SettingsView = {
  caps?: {
    marketingDailyCap: number;
    operationalDailyCap: number;
    operationalRecipientDailyCap: number;
  };
  isEnabled: boolean;
  /** ق-566: his mail of a new order: always on, unless the platform owner stopped it. */
  orderMail: boolean;
  preferences: Preferences;
  courierDispatch?: { enabled: boolean };
  dailyDigest?: { enabled: boolean; hour: number };
  senderId: string | null;
  emailProviderConfigured: boolean;
  smsProviderConfigured: boolean;
  whatsappTemplates?: Record<string, string>;
  whatsappMode?: string;
};
export type LogRow = {
  id: string;
  eventType: string;
  recipientKind: string;
  channel: string;
  recipient: string | null;
  status: string;
  attemptCount: number;
  lastOutcome: string | null;
  sentAt: string | null;
  createdAt: string;
  summary: { orderNumber: string | null; productName: string | null; toStatus: string | null };
};
