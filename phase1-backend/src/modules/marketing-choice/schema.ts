import { z } from "zod";

/** ق-483 — «عروض المتجر» on or off, for the signed-in customer. */
export const marketingChoiceSchema = z.object({ optIn: z.boolean() }).strict();
