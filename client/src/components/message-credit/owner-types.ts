/** ق-517 — what the owner's credit page reads. */
export interface CreditSettings {
  /** The price of 500 codes. */
  packPriceIqd: number;
  /** How many codes one SMS takes. */
  smsUnits: number;
  trialCodes: number;
  /** What a merchant is given once for finishing his store's first path. */
  startGiftCodes: number;
  /** What the message company takes for one; null until the owner writes it. */
  whatsappCostIqd: number | null;
  smsCostIqd: number | null;
}
export interface CreditPlan {
  code: string;
  name: string;
  monthlyCodes: number;
  isActive: boolean;
}
export interface CreditMerchant {
  id: string;
  name: string;
  planName: string | null;
  isTrial: boolean;
  left: number;
}
export interface Topup {
  id: string;
  units: number;
  amountIqd: number;
  merchantName: string;
  recordedByLabel: string;
  createdAt: string;
}
export const PACK = 500;
