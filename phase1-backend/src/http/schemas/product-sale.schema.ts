/**
 * Ideas study ك-4 — a product's scheduled sale: 1–90 percent off from `startsAt` to `endsAt`
 * (ISO instants). The window rules that need the clock live in the service.
 */
import { z } from "zod";

export const productSaleParamsSchema = z.object({ productId: z.string().uuid() }).passthrough();

export const productSaleSchema = z.object({
  percent: z.number().int().min(1).max(90),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
});
