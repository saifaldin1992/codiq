/** zod shapes for messaging (slice ر-أ). A card is the server's: no schema here accepts one. */
import { z } from "zod";

const ASSISTANT_ACTIONS = ["orders", "cancel", "problem", "delivery", "human"] as const;
export type AssistantAction = (typeof ASSISTANT_ACTIONS)[number];

const body = z.string().trim().min(1, "اكتب رسالتك").max(2000, "الرسالة أطول من ٢٠٠٠ حرف");

export const openConversationSchema = z
  .object({ storeSlug: z.string().trim().min(1).max(120), orderId: z.string().uuid().optional() })
  .strict();

/** The shopper writes, or presses one of the assistant's buttons — one of the two. */
export const shopperSendSchema = z
  .object({ body: body.optional(), action: z.enum(ASSISTANT_ACTIONS).optional() })
  .strict()
  .refine((input) => Boolean(input.body) !== Boolean(input.action), {
    message: "أرسل نصّاً أو اختر زرّاً",
  });

export const storeSendSchema = z.object({ body }).strict();

/** The store may start a conversation only about an order a shopper placed with it. */
export const storeStartSchema = z.object({ orderId: z.string().uuid(), body }).strict();

export const inboxQuerySchema = z.object({
  status: z.enum(["open", "waiting_store", "waiting_customer", "closed"]).optional(),
  cursor: z.string().max(512).optional(),
  limit: z.unknown().optional(),
});

export const threadQuerySchema = z.object({
  after: z.string().uuid().optional(),
  cursor: z.string().max(512).optional(),
});
