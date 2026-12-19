/** ق-322 — what a browser hands over when it says yes (PushSubscription.toJSON()). */
import { z } from "zod";

/** base64url, as the browser encodes the keys. */
const key = (min: number, max: number) =>
  z
    .string()
    .min(min)
    .max(max)
    .regex(/^[A-Za-z0-9_-]+={0,2}$/);

export const subscribeSchema = z.object({
  endpoint: z.string().url().max(2000),
  keys: z.object({ p256dh: key(80, 100), auth: key(16, 32) }),
  /** The second, separate yes: offers and announcements, not only the shopper's own orders. */
  marketing: z.boolean().default(false),
});
export type SubscribeInput = z.infer<typeof subscribeSchema>;

export const unsubscribeSchema = z.object({ endpoint: z.string().url().max(2000) });

/** ق-322: the store writes the body only — its name is the title, its market page the link. */
export const broadcastSchema = z.object({ body: z.string().trim().min(1).max(120) });
