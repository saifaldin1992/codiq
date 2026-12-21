/** The notification centre's shapes — split from NotificationCenter.tsx, which is over its size. */
export type Preferences = { orderCreated: boolean; orderStatusChanged: boolean; lowStock: boolean };
export type SettingsView = {
  caps?: {
    marketingDailyCap: number;
    operationalDailyCap: number;
    operationalRecipientDailyCap: number;
  };
  isEnabled: boolean;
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
