/** ق-520 — what the till's screen sends beside its sales. */
import { z } from "zod";
import { TILL_RETURN_REASONS } from "../../../../shared/pos/refund.js";

export const tillCodeQuerySchema = z.object({ code: z.string().trim().min(1).max(120) });

/** ق-521: the receipt, as the merchant sets it once. */
export const receiptSettingsSchema = z.strictObject({
  paper: z.enum(["80", "58"]),
  logo: z.boolean(),
  /** Print after every sale without being asked. */
  auto: z.boolean(),
  foot: z.string().trim().max(60),
});
export type ReceiptSettings = z.infer<typeof receiptSettingsSchema>;

export const RECEIPT_DEFAULTS: ReceiptSettings = { paper: "80", logo: true, auto: false, foot: "" };

/** ق-522: a receipt's number as typed or scanned, in Arabic digits too. */
export const tillNumberQuerySchema = z.object({
  number: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .transform((typed) => typed.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15))),
});

export const tillReturnSchema = z.strictObject({
  returnId: z.uuid(),
  deviceId: z.uuid(),
  orderId: z.uuid(),
  reason: z.enum(TILL_RETURN_REASONS),
  /** What the cashier saw and gave. */
  refundIqd: z.number().int().min(0),
  lines: z
    .array(
      z.strictObject({
        itemId: z.uuid(),
        quantity: z.number().int().min(1).max(9999),
        damaged: z.boolean(),
      })
    )
    .min(1)
    .max(100),
});
export type TillReturn = z.infer<typeof tillReturnSchema>;

const drawerIqd = z.number().int().min(0).max(1_000_000_000_000);

export const tillDayQuerySchema = z.object({ deviceId: z.uuid() });

/** ق-523: the drawer as counted, beside what the cashier was shown it should hold. */
export const tillDayCloseSchema = z.strictObject({
  closeId: z.uuid(),
  deviceId: z.uuid(),
  openingIqd: drawerIqd,
  takenIqd: drawerIqd,
  countedIqd: drawerIqd,
  expectedIqd: z.number().int(),
  reason: z.string().trim().max(80),
});
export type TillDayClose = z.infer<typeof tillDayCloseSchema>;
