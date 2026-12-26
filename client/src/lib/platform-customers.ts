/**
 * و-2 / و-3 (ق-366) — the owner's calls for the platform's customers: one row per phone, the
 * export link, and one internal number in full. The list pages by cursor. The owner alone; the
 * server refuses anyone else.
 */
import { dashboardApi } from "@/lib/dashboard-api";
import type { ReliabilityRecord } from "@shared/customers/reliability";

type PlatformCustomerRow = {
  phone: string;
  internalId: string | null;
  marketAccount: boolean;
  /** ق-518: nobody confirmed the number, and its account has nothing in it. */
  numberFreeable: boolean;
  firstSeenAt: string;
  stores: number;
  orders: number;
  lastOrderAt: string | null;
};
export type CustomerIdentityDetail = {
  internalId: string;
  phone: string;
  firstSeenAt: string;
  reliability: ReliabilityRecord;
  marketAccount: { name: string | null; since: string } | null;
  stores: {
    storeSlug: string;
    storeName: string;
    name: string;
    guest: boolean;
    phoneVerified: boolean;
    since: string;
    orders: number;
    lastOrderAt: string | null;
  }[];
  lookups: {
    total: number;
    recent: { storeSlug: string; storeName: string; source: string; at: string }[];
  };
};

const BASE = "/api/platform/customers";
const searchOf = (q: string) => (q.trim() ? `q=${encodeURIComponent(q.trim())}` : "");

export type PlatformCustomerPage = {
  total: number;
  customers: PlatformCustomerRow[];
  nextCursor: string | null;
};

/** One page of a search; the next one starts after `cursor`. */
export const platformCustomers = (q: string, cursor: string | null) =>
  dashboardApi<PlatformCustomerPage>(
    `${BASE}?${[searchOf(q), cursor ? `cursor=${encodeURIComponent(cursor)}` : ""]
      .filter(Boolean)
      .join("&")}`
  );

export const platformCustomersExportHref = (q: string) => `${BASE}/export.csv?${searchOf(q)}`;

export const freeMarketNumber = (phone: string) =>
  dashboardApi(`${BASE}/free-number`, { method: "POST", body: JSON.stringify({ phone }) });

export const customerIdentity = (internalId: string) =>
  dashboardApi<CustomerIdentityDetail>(`${BASE}/${encodeURIComponent(internalId)}`);
