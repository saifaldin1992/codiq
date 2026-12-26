/** و-2 / و-3 (ق-366) — the owner's search of the platform's customers. */
import { z } from "zod";

export const customerDirectorySchema = z.object({
  q: z.string().max(64).optional(),
  cursor: z.string().max(512).optional(),
});
export const customerExportSchema = customerDirectorySchema.pick({ q: true });
/** As the list gives it. */
export const freeNumberSchema = z.object({ phone: z.string().regex(/^\+9647\d{9}$/) });
export const internalCustomerParamsSchema = z.object({ internalId: z.string().uuid() });
