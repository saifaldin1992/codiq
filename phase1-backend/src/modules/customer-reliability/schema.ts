/** zod shapes for «موثوقيّة الزبون» (ق-365). The phone's format is the service's own refusal. */
import { z } from "zod";

export const reliabilityLookupSchema = z.object({
  phone: z.string().trim().min(1).max(40),
  // Where the merchant typed it: the lookup screen, or the manual order form.
  source: z.enum(["lookup", "manual_order"]).default("lookup"),
});
