/** ق-408, ق-409, ق-414 — the words and the shapes of the account between a merchant and Codiq. */
import { RENEWAL_NOTICE_DAYS } from "@shared/plans/renewal";
import { arAccount, arPaymentMethods } from "@/i18n/ar-account";
import { baghdadToday, dayForDisplay } from "@/lib/baghdad-time";
import { numberFormat } from "@/lib/locale";

export function accountText(key: keyof typeof arAccount, values: Record<string, string> = {}) {
  return arAccount[key].replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? "");
}

/** ق-415: a change of terms is a new version, not an edit in place; who moves to it, and when. */
export const versionPublished = (version: number) =>
  accountText("versionPublished", {
    version: String(version),
    renewal: accountText("versionRenewal", { days: numberFormat.format(RENEWAL_NOTICE_DAYS) }),
  });

export type PaymentMethod = keyof typeof arPaymentMethods;
/** The first month's money, in hand: how it came and the day it did. */
export type FirstPayment = { method: PaymentMethod; day: string };
/** A past day is its noon; today is now, which the server writes itself. */
export const paidAtOf = (day: string) =>
  !day || day >= baghdadToday() ? undefined : dayForDisplay(day).toISOString();

export const PAYMENT_METHODS = Object.entries(arPaymentMethods) as [PaymentMethod, string][];

export type PaymentLine = {
  id: string;
  kind: "account" | "subscription";
  direction: "from_merchant" | "to_merchant";
  amountIqd: number;
  method: PaymentMethod;
  paidAt: string;
  months: number | null;
  reference: string | null;
  note: string | null;
  recordedByLabel: string;
  correctedAt: string | null;
};

/** ق-409: a closed period, with the balance before it and after it. */
export type SettledPeriod = {
  id: string;
  periodFrom: string;
  periodTo: string;
  ordersCount: number;
  commissionIqd: number;
  platformDiscountIqd?: number;
  netPayoutIqd: number | null;
  openingBalanceIqd: number;
  closingBalanceIqd: number;
  note: string | null;
};

/** ق-414: the one number between a merchant and Codiq, and what it is made of. */
export type AccountNow = {
  dueToCodiqIqd: number;
  dueToMerchantIqd: number;
  subscriptionDueIqd: number;
  /** His orders' account: above zero Codiq owes him. */
  balanceIqd: number;
};

/** Who reads the account: the same number is «عليك» to the merchant and «على التاجر» to Codiq. */
export type AccountViewer = "merchant" | "platform";
const BALANCE = {
  merchant: { owed: "openingYouOwe", owing: "openingOwesYou" },
  platform: { owed: "heOwes", owing: "owesHim" },
} as const;

/** Whose the balance is. Above zero Codiq owes the merchant (ق-409). */
export function balanceText(balanceIqd: number, viewer: AccountViewer = "platform") {
  if (balanceIqd === 0) return accountText("even");
  const amount = numberFormat.format(Math.abs(balanceIqd));
  return accountText(BALANCE[viewer][balanceIqd < 0 ? "owed" : "owing"], { amount });
}

export const failureText = (error: unknown) =>
  error instanceof Error ? error.message : accountText("failed");
