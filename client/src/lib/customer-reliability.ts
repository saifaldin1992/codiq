/**
 * ق-365 — «موثوقيّة الزبون»: the record the server returns, and the one call that looks a phone
 * up (written down and counted against the store's day; the server refuses past it).
 */
import { dashboardApi } from "@/lib/dashboard-api";
import type { ReliabilityRecord } from "@shared/customers/reliability";

export type { ReliabilityRecord };
export type ReliabilityLookup = { record: ReliabilityRecord; remainingToday: number };
export type ReliabilityView = { open: boolean; dailyLimit: number; minRated: number };

const base = (storeSlug: string) =>
  `/api/merchant/stores/${encodeURIComponent(storeSlug)}/customer-reliability`;

export const reliabilityView = (storeSlug: string) =>
  dashboardApi<ReliabilityView>(base(storeSlug));

export const lookUpPhone = (storeSlug: string, phone: string, source: "lookup" | "manual_order") =>
  dashboardApi<ReliabilityLookup>(`${base(storeSlug)}/lookups`, {
    method: "POST",
    body: JSON.stringify({ phone, source }),
  });
