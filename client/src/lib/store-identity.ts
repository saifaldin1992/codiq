/**
 * Ideas study ل-6 (ق-289) — identity verification: the merchant's card and the owner's queue.
 * The document is a photo the owner opens while the request waits; his decision deletes it.
 */
import { t } from "@/i18n";
import { dashboardApi, dashboardFetch } from "@/lib/dashboard-api";

export const DOCUMENT_KINDS = [
  "national_id",
  "business_certificate",
  "commercial_register",
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

/** ق-434: the owner verified the store himself; no document was sent. */
type VerifiedKind = DocumentKind | "without_document";

export const documentKindLabel = (kind: VerifiedKind | null) =>
  kind ? t(`identity.kind.${kind}`) : "—";

export type StoreIdentity = {
  identityVerifiedAt: string | null;
  identityDocumentKind: VerifiedKind | null;
  identityDueAt: string | null;
  marketStatus: string;
  marketHiddenUnverified: boolean;
  graceDays: number;
  latestRequest: {
    id: string;
    documentKind: DocumentKind;
    status: "pending" | "approved" | "rejected";
    decisionNote: string | null;
    decidedAt: string | null;
    createdAt: string;
  } | null;
};

export type PendingIdentity = {
  id: string;
  documentKind: DocumentKind;
  documentNumber: string | null;
  createdAt: string;
  store: {
    name: string;
    slug: string;
    marketStatus: string;
    identityDueAt: string | null;
    merchant: { ownerName: string | null; phone: string | null };
  };
};

export type IdentityStore = {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  marketStatus: string;
  identityDueAt: string | null;
  marketHiddenUnverified: boolean;
  identityVerifiedAt: string | null;
  identityDocumentKind: VerifiedKind | null;
  identityVerifiedByOwner: { displayName: string } | null;
};

export type IdentityFilter = "pending" | "unverified" | "verified";

export async function fetchStoreIdentity(storeSlug: string) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/identity`;
  return (await dashboardApi<{ identity: StoreIdentity }>(url)).identity;
}

export function sendIdentity(
  storeSlug: string,
  input: { documentKind: DocumentKind; documentNumber: string; image: File }
) {
  const form = new FormData();
  form.append("documentKind", input.documentKind);
  if (input.documentNumber.trim()) form.append("documentNumber", input.documentNumber.trim());
  form.append("image", input.image);
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/identity`;
  return dashboardFetch<{ request: { id: string } }>(url, { method: "POST", body: form });
}

export function fetchIdentityQueue(filter: IdentityFilter, cursor: string | null) {
  const query = new URLSearchParams({ filter });
  if (cursor) query.set("cursor", cursor);
  return dashboardApi<{
    requests?: PendingIdentity[];
    stores?: IdentityStore[];
    nextCursor: string | null;
  }>(`/api/platform/identity?${query}`);
}

export const identityDocumentUrl = (requestId: string) =>
  `/api/platform/identity/requests/${encodeURIComponent(requestId)}/document`;

export function decideIdentity(requestId: string, decision: "approve" | "reject", note: string) {
  const url = `/api/platform/identity/requests/${encodeURIComponent(requestId)}/decision`;
  return dashboardApi<{ status: string }>(url, {
    method: "POST",
    body: JSON.stringify({ decision, ...(note.trim() ? { note: note.trim() } : {}) }),
  });
}

export function verifyStoreMyself(storeId: string) {
  const url = `/api/platform/identity/stores/${encodeURIComponent(storeId)}/verify`;
  return dashboardApi<{ status: string }>(url, { method: "POST" });
}
