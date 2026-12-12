/**
 * Ideas study ع-1 — the delivery stages a store hides. The codes are checked against the fixed
 * list by the service (and by the database); here only the shape: at most the whole list.
 */
import { z } from "zod";

export const hiddenDeliveryStagesSchema = z.object({
  hidden: z.array(z.string().min(1).max(40)).max(20),
});
