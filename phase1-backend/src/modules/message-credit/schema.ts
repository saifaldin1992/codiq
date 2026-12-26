import { z } from "zod";
import { directoryQuerySchema, paginationQuerySchema } from "../../http/schemas/list.schema.js";
import { creditSettingsSchema, PACK } from "../../services/message-credit/settings.js";

export const entriesQuerySchema = paginationQuerySchema.extend({
  channel: z.enum(["whatsapp", "sms"]).optional(),
});
export const merchantsQuerySchema = directoryQuerySchema;
export const topupsQuerySchema = paginationQuerySchema;
export const settingsSchema = creditSettingsSchema;
export const topupSchema = z.object({
  merchantId: z.uuid("اختر التاجر."),
  units: z.union([z.literal(PACK), z.literal(2 * PACK)], "يُضاف ٥٠٠ رمز أو ١٬٠٠٠."),
  /** The price on the screen of whoever took the money. */
  priceIqd: z.number().int().min(0),
  paymentReceived: z.literal(true, "أكّد أنك استلمت المبلغ."),
  /** One press of the button. */
  requestId: z.uuid(),
});
