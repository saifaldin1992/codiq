/**
 * Ideas study ع-11 — PATCH /merchant/profile. Only the two display fields; the email and the
 * phone are sign-in identifiers, so any other key is refused here (their door is «الأمان»).
 * The lengths are the service's to enforce, with the same sentences as registration.
 */
import { z } from "zod";

export const updateMerchantProfileSchema = z.strictObject({
  ownerName: z.string().optional(),
  businessName: z.string().optional(),
});
