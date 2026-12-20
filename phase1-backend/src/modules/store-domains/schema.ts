import { z } from "zod";

export const connectDomainSchema = z.object({ hostname: z.string().trim().min(3).max(260) });
