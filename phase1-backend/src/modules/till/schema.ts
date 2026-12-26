/** ق-520 — what the till's screen sends beside its sales. */
import { z } from "zod";

export const tillCodeQuerySchema = z.object({ code: z.string().trim().min(1).max(120) });
