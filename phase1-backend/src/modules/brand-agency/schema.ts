/** ق-538 — the merchant's paper and the owner's answer to it. */
import { z } from "zod";

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "اختر تاريخ انتهاء الورقة.")
  .refine((value) => !Number.isNaN(Date.parse(value)), "اختر تاريخ انتهاء الورقة.");

export const agencyPaperSchema = z.object({ endsOn: day });
export const agencyBrandSchema = z.object({ brandId: z.string().uuid() });
export const agencyParamsSchema = z.object({ agencyId: z.string().uuid() });

export const agencyAnswerSchema = z
  .object({
    decision: z.enum(["approve", "reject", "withdraw"]),
    note: z.string().trim().max(500).optional(),
    // the date as the owner reads it on the paper, when the merchant wrote another
    endsOn: day.optional(),
  })
  .refine((input) => input.decision === "approve" || Boolean(input.note), {
    message: "اكتب السبب ليعرفه التاجر.",
    path: ["note"],
  });
export type AgencyAnswer = z.infer<typeof agencyAnswerSchema>;

export const agencyQueueSchema = z.object({
  filter: z.enum(["pending", "approved"]).default("pending"),
  cursor: z.string().max(400).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
