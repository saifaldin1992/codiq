/** zod shapes for reels. Upload fields arrive as multipart strings. */
import { z } from "zod";

export const reelUploadSchema = z.object({
  caption: z.string().trim().max(300).optional(),
  productId: z
    .string()
    .uuid()
    .optional()
    .or(z.literal("").transform(() => undefined)),
});
export const reelDecisionSchema = z.object({
  approve: z.boolean(),
  note: z.string().trim().max(300).optional(),
});
export const reelQueueQuerySchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  cursor: z.string().max(512).optional(),
  limit: z.unknown().optional(),
});
export const reelFeedQuerySchema = z.object({
  store: z.string().trim().max(120).optional(),
  /** One product's reels — its page shows them. */
  product: z.string().uuid("معرّف المنتج غير صالح.").optional(),
  /** «views»: «الأكثر رواجاً الآن», a top list without a cursor. Default: newest first. */
  sort: z.enum(["new", "views"]).optional(),
  /** S-7: the products filters' «عروض» and rating floors, the same values and meaning. */
  discount: z.enum(["any", "30", "50"]).optional(),
  rating: z.enum(["3", "excellent"]).optional(),
  q: z.string().trim().max(80).optional(),
  cursor: z.string().max(512).optional(),
  limit: z.unknown().optional(),
});
export const reelLikeSchema = z.object({ liked: z.boolean() });
