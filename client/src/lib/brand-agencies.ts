/** ق-538 — the owner's calls: the papers waiting, one of them, and the answer to it. */
import { dashboardApi } from "@/lib/dashboard-api";

export type Agency = {
  id: string;
  brandName: string;
  /** What the store calls the brand now. */
  nameNow: string;
  endsOn: string;
  createdAt: string;
  store: {
    name: string;
    slug: string;
    merchant: { ownerName: string | null; phone: string | null };
  };
};

export type AgencyFilter = "pending" | "approved";
export type AgencyAnswer = {
  decision: "approve" | "reject" | "withdraw";
  note?: string;
  endsOn?: string;
};

export const agenciesUrl = (filter: AgencyFilter) =>
  `/api/platform/brand-agencies?filter=${filter}`;

export const agencyPaperUrl = (agencyId: string) =>
  `/api/platform/brand-agencies/${encodeURIComponent(agencyId)}/paper`;

export function answerAgency(agencyId: string, answer: AgencyAnswer) {
  const url = `/api/platform/brand-agencies/${encodeURIComponent(agencyId)}/answer`;
  return dashboardApi<{ status: string }>(url, { method: "POST", body: JSON.stringify(answer) });
}
