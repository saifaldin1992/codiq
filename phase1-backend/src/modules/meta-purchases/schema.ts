import { z } from "zod";

/** Left out, a field stays as it is; null or empty clears it. */
export const metaPurchasesSchema = z
  .object({
    metaKey: z.string().trim().max(1000).nullable().optional(),
    testCode: z.string().trim().max(60).nullable().optional(),
  })
  .strict();

export type MetaPurchasesInput = z.infer<typeof metaPurchasesSchema>;
