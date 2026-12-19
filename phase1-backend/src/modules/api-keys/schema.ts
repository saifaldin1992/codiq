/** zod shapes for a store's API keys (ق-323). */
import { z } from "zod";

export const createKeySchema = z.object({ name: z.string().trim().min(1).max(60) });
export const keyParamsSchema = z.object({ keyId: z.string().uuid() });
