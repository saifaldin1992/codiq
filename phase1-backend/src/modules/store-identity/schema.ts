/** Ideas study ل-6 — the merchant's identity request and the owner's decision on it. */
import { z } from "zod";

const IDENTITY_DOCUMENT_KINDS = [
  "national_id",
  "business_certificate",
  "commercial_register",
] as const;

/** The fields beside the image. The number is optional: a certificate may not carry one. */
export const identitySubmitSchema = z.object({
  documentKind: z.enum(IDENTITY_DOCUMENT_KINDS),
  documentNumber: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((value) => (value ? value : undefined))
    .refine((value) => value === undefined || value.length >= 4, "رقم الوثيقة قصير جدّاً."),
});
export type IdentitySubmitInput = z.infer<typeof identitySubmitSchema>;

export const identityDecisionSchema = z
  .object({
    decision: z.enum(["approve", "reject"]),
    note: z.string().trim().max(500).optional(),
  })
  // a merchant who is refused is told why, or he cannot send the right document next time
  .refine((input) => input.decision === "approve" || Boolean(input.note), {
    message: "اكتب سبب الرفض ليعرفه التاجر.",
    path: ["note"],
  });
export type IdentityDecisionInput = z.infer<typeof identityDecisionSchema>;

const IDENTITY_QUEUE_FILTERS = ["pending", "unverified", "verified"] as const;
export const identityQueueSchema = z.object({
  filter: z.enum(IDENTITY_QUEUE_FILTERS).default("pending"),
  cursor: z.string().max(400).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const identityRequestParamsSchema = z.object({ requestId: z.string().uuid() });
export const identityStoreParamsSchema = z.object({ storeId: z.string().uuid() });
