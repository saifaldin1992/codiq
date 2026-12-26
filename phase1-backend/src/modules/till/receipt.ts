/**
 * ق-521 — what the till needs to print by itself, kept on the device for when there is no
 * connection: the store as the paper names it, its choices for the paper, who is at the counter,
 * and the last receipt number each device reached.
 */
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { storeLogoUrl } from "../market-stores/presentation.js";
import { RECEIPT_DEFAULTS, receiptSettingsSchema, type ReceiptSettings } from "./schema.js";

/** Whatever no longer fits falls back to its default: an old row never stops the printing. */
function readSettings(stored: unknown): ReceiptSettings {
  const row = stored && typeof stored === "object" ? stored : {};
  const read = receiptSettingsSchema.safeParse({ ...RECEIPT_DEFAULTS, ...row });
  return read.success ? read.data : RECEIPT_DEFAULTS;
}

async function shopOnPaper(storeId: string) {
  const db = await dbForStore(storeId);
  const store = await db.store.findUniqueOrThrow({
    where: { id: storeId },
    select: {
      ...{ slug: true, name: true, addressLine: true, city: true, supportPhone: true },
      ...{ logoObjectKey: true, receiptSettings: true },
    },
  });
  return {
    shop: {
      name: store.name,
      address: [store.addressLine, store.city].filter(Boolean).join("، ") || null,
      phone: store.supportPhone,
      logoUrl: storeLogoUrl(store.slug, store.logoObjectKey),
    },
    receipt: readSettings(store.receiptSettings),
  };
}

async function lastNumbers(storeId: string): Promise<Record<string, number>> {
  const db = await dbForStore(storeId);
  const rows = await db.posTicket.groupBy({
    by: ["deviceId"],
    where: { storeId, receiptNumber: { not: null } },
    _max: { receiptNumber: true },
  });
  return Object.fromEntries(rows.map((row) => [row.deviceId, row._max.receiptNumber ?? 0]));
}

export async function tillSetup(storeId: string, cashier: string) {
  const [paper, numbers] = await Promise.all([shopOnPaper(storeId), lastNumbers(storeId)]);
  return { cashier, ...paper, lastNumbers: numbers };
}

export async function saveReceiptSettings(storeId: string, receiptSettings: ReceiptSettings) {
  const db = await dbForStoreWrite(storeId);
  await db.store.update({ where: { id: storeId }, data: { receiptSettings } });
  return receiptSettings;
}
