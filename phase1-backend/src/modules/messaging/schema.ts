/** zod shapes for messaging (slice ر-أ). A card is the server's: no schema here accepts one. */
import { z } from "zod";

const ASSISTANT_ACTIONS = ["orders", "cancel", "problem", "delivery", "human"] as const;
export type AssistantAction = (typeof ASSISTANT_ACTIONS)[number];

const body = z.string().trim().min(1, "اكتب رسالتك").max(2000, "الرسالة أطول من ٢٠٠٠ حرف");

export const openConversationSchema = z
  .object({ storeSlug: z.string().trim().min(1).max(120), orderId: z.string().uuid().optional() })
  .strict();

/** The last message the writer's screen holds: the answer brings all that came after it. */
const after = z.string().uuid().optional();

/** The shopper writes, or presses one of the assistant's buttons — one of the two. */
export const shopperSendSchema = z
  .object({ body: body.optional(), action: z.enum(ASSISTANT_ACTIONS).optional(), after })
  .strict()
  .refine((input) => Boolean(input.body) !== Boolean(input.action), {
    message: "أرسل نصّاً أو اختر زرّاً",
  });

export const storeSendSchema = z.object({ body, after }).strict();

/** The store may start a conversation only about an order a shopper placed with it. */
export const storeStartSchema = z.object({ orderId: z.string().uuid(), body }).strict();

/** The storefront customer opens his conversation with the store — about an order, or not. */
export const customerOpenSchema = z.object({ orderId: z.string().uuid().optional() }).strict();

/** «Was it resolved?» and a score — Samsung's two closing questions. */
export const ratingSchema = z
  .object({
    score: z.number().int().min(1, "من ١ إلى ٥").max(5, "من ١ إلى ٥"),
    resolved: z.boolean(),
    comment: z.string().trim().max(500, "التعليق أطول من ٥٠٠ حرف").optional(),
  })
  .strict();

export const muteSchema = z.object({ muted: z.boolean() }).strict();

const title = z.string().trim().min(1, "اكتب عنواناً").max(60, "العنوان أطول من ٦٠ حرفاً");
export const savedReplySchema = z.object({ title, body }).strict();
export const savedReplyPatchSchema = z
  .object({ title: title.optional(), body: body.optional() })
  .strict()
  .refine((input) => input.title !== undefined || input.body !== undefined, {
    message: "لا شيء لتعديله",
  });
export const savedRepliesQuerySchema = z.object({
  cursor: z.string().max(512).optional(),
  limit: z.unknown().optional(),
});

export const inboxQuerySchema = z.object({
  status: z.enum(["open", "waiting_store", "waiting_customer", "closed"]).optional(),
  cursor: z.string().max(512).optional(),
  limit: z.unknown().optional(),
});

export const threadQuerySchema = z.object({
  after: z.string().uuid().optional(),
  cursor: z.string().max(512).optional(),
});

// ── ر-ب: the platform and its stores ─────────────────────────────────────────────
const deskBody = z.string().trim().min(1, "اكتب رسالتك").max(4000, "الرسالة أطول من ٤٠٠٠ حرف");
export const platformSendSchema = z.object({ body: deskBody }).strict();
/** The platform opens (or continues) a store's conversation by the store's slug. */
export const platformOpenSchema = z
  .object({ storeSlug: z.string().trim().min(1).max(120), body: deskBody })
  .strict();
export const deskQuerySchema = z.object({
  status: z.enum(["waiting_platform", "waiting_store", "closed"]).optional(),
  cursor: z.string().max(512).optional(),
  limit: z.unknown().optional(),
});

/**
 * An announcement to every merchant, or to those on a plan and/or with a store in a governorate.
 */
export const broadcastSchema = z
  .object({
    title: z.string().trim().min(1, "اكتب عنواناً").max(120, "العنوان أطول من ١٢٠ حرفاً"),
    body: deskBody,
    plan: z.string().trim().min(1).max(60).optional(),
    governorate: z.string().trim().min(1).max(60).optional(),
  })
  .strict();
export const pageQuerySchema = z.object({
  cursor: z.string().max(512).optional(),
  limit: z.unknown().optional(),
});

/** Samsung Members' «report»: why this message is wrong, in one of four words, and a note. */
export const reportSchema = z
  .object({
    reason: z.enum(["abuse", "spam", "fraud", "other"]),
    note: z.string().trim().max(500, "الملاحظة أطول من ٥٠٠ حرف").optional(),
  })
  .strict();
export const reportQueueSchema = z.object({
  status: z.enum(["open", "dismissed", "removed"]).optional(),
  cursor: z.string().max(512).optional(),
  limit: z.unknown().optional(),
});
/** ر-د: the model trial's cost and ratings over the last N days. */
export const assistantUsageSchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(30),
});
export const reportDecisionSchema = z.object({ decision: z.enum(["dismiss", "remove"]) }).strict();

/** «Escalate to a supervisor»: the conversation goes to Codiq support, with the reason. */
export const escalateSchema = z
  .object({ reason: z.string().trim().min(1, "اكتب السبب").max(500, "السبب أطول من ٥٠٠ حرف") })
  .strict();
export const escalationQueueSchema = z.object({
  state: z.enum(["open", "resolved"]).optional(),
  cursor: z.string().max(512).optional(),
  limit: z.unknown().optional(),
});

/** ر-ج: a one-to-one line opens with a colleague named by kind and id, from the inbox's list. */
export const teamDirectSchema = z
  .object({
    to: z
      .object({
        kind: z.enum(["merchant", "staff", "platform_owner", "platform_staff"]),
        id: z.string().uuid(),
      })
      .strict(),
  })
  .strict();
