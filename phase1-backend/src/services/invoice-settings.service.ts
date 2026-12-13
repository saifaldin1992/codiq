/**
 * Ideas study ج-8 — read and save a store's invoice choices. What is stored is whatever passed
 * the schema when it was saved; on read it is checked again key by key and anything that no
 * longer fits falls back to its default, so an old or hand-edited row can never break a print.
 */
import { dbForStore, dbForStoreWrite } from "../db/tenant-router.js";
import {
  INVOICE_DEFAULTS,
  invoiceSettingsSchema,
  type InvoiceSettings,
} from "../http/schemas/invoice-settings.schema.js";

function normalized(stored: unknown): InvoiceSettings {
  const row = stored && typeof stored === "object" ? (stored as Record<string, unknown>) : {};
  const result = { ...INVOICE_DEFAULTS };
  for (const key of Object.keys(INVOICE_DEFAULTS) as (keyof InvoiceSettings)[]) {
    const field = invoiceSettingsSchema.shape[key].safeParse(row[key]);
    if (field.success) Object.assign(result, { [key]: field.data });
  }
  return result;
}

export async function readInvoiceSettings(storeId: string): Promise<InvoiceSettings> {
  const db = await dbForStore(storeId);
  const store = await db.store.findUnique({
    where: { id: storeId },
    select: { invoiceSettings: true },
  });
  return normalized(store?.invoiceSettings);
}

export async function saveInvoiceSettings(storeId: string, settings: InvoiceSettings) {
  const db = await dbForStoreWrite(storeId);
  await db.store.update({ where: { id: storeId }, data: { invoiceSettings: settings } });
  return normalized(settings);
}
