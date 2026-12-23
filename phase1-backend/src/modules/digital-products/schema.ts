import { z } from "zod";

/** A batch of codes, one per line as the merchant pasted them. */
export const digitalCodesSchema = z.object({
  codes: z.array(z.string().max(500)).min(1).max(1000),
});
