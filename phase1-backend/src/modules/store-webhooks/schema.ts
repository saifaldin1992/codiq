import { z } from "zod";
import { WEBHOOK_EVENTS } from "./events.js";

export const createWebhookSchema = z.object({
  url: z.string().trim().min(9).max(500),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1).max(WEBHOOK_EVENTS.length),
});

export const webhookParamsSchema = z.object({
  storeSlug: z.string(),
  webhookId: z.string().uuid(),
});
