/**
 * ق-182 — the shape of a Resend (Svix) event, read only AFTER its signature
 * verified. Loose on purpose: the provider adds fields, and an event of a type
 * we do not handle is acknowledged, not rejected.
 */
import { z } from "zod";

export const resendEventSchema = z
  .object({
    type: z.string(),
    data: z
      .object({
        /** ق-576: Resend's number for the message, the one its answer gave when it was sent. */
        email_id: z.string().optional(),
        subject: z.string().optional(),
        bounce: z.object({ type: z.string(), subType: z.string() }).partial().optional(),
        failed: z.object({ reason: z.string() }).partial().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export type ResendEvent = z.infer<typeof resendEventSchema>;
