/** ق-520 — what the till's screen sends beside its sales. */
import { z } from "zod";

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
