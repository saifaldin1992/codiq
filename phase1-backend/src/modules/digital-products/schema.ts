import { z } from "zod";

/** Making a product digital, changing what it hands over, or making it physical again. */
export const digitalSettingsSchema = z
  .object({
    kind: z.enum(["codes", "content"]).nullable(),
    content: z.string().trim().min(1).max(2000).nullable().optional(),
  })
  .refine((value) => value.kind !== "content" || Boolean(value.content), {
    message: "اكتب ما يستلمه المشتري (نصّاً أو رابطاً).",
    path: ["content"],
  });

/** A batch of codes, one per line as the merchant pasted them. */
export const digitalCodesSchema = z.object({
  codes: z.array(z.string().max(500)).min(1).max(1000),
});
