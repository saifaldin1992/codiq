/**
 * Ideas study ج-8 — the invoice customizer's choices, as the server keeps them
 * (phase1-backend/src/http/schemas/invoice-settings.schema.ts).
 */
import { dashboardApi } from "@/lib/dashboard-api";

export type InvoiceChoice = {
  headerNote: string;
  footerNote: string;
  supportPhone: string;
  showIssueDate: boolean;
  showSku: boolean;
  showImages: boolean;
  showNote: boolean;
  showQr: boolean;
};

const url = (storeSlug: string) =>
  `/api/merchant/stores/${encodeURIComponent(storeSlug)}/settings/invoice`;

export async function fetchInvoiceChoice(storeSlug: string) {
  return (await dashboardApi<{ invoice: InvoiceChoice }>(url(storeSlug))).invoice;
}

export async function saveInvoiceChoice(storeSlug: string, choice: InvoiceChoice) {
  const answer = await dashboardApi<{ invoice: InvoiceChoice }>(url(storeSlug), {
    method: "PUT",
    body: JSON.stringify(choice),
  });
  return answer.invoice;
}
