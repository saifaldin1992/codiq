/**
 * Ideas study ج-8 — the invoice customizer's choices. Every key is optional on the wire and
 * filled from the defaults on read, so a store that never opened the customizer prints exactly
 * the invoice it printed before. Unknown keys are refused rather than stored.
 */
import { z } from "zod";

const line = (max: number) => z.string().trim().max(max);

export const invoiceSettingsSchema = z
  .object({
    headerNote: line(200),
    footerNote: line(300),
    supportPhone: line(30),
    showIssueDate: z.boolean(),
    showSku: z.boolean(),
    showImages: z.boolean(),
    showNote: z.boolean(),
    showQr: z.boolean(),
  })
  .strict();

export type InvoiceSettings = z.infer<typeof invoiceSettingsSchema>;

/** The invoice as it printed before the customizer: the customer's note, nothing more. */
export const INVOICE_DEFAULTS: InvoiceSettings = {
  headerNote: "",
  footerNote: "",
  supportPhone: "",
  showIssueDate: false,
  showSku: false,
  showImages: false,
  showNote: true,
  showQr: false,
};
