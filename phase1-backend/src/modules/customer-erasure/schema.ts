/** ق-420 — deleting an account asks for its password, when it has one. */
import { z } from "zod";

export const eraseAccountSchema = z.object({ password: z.string().max(200).optional() });
