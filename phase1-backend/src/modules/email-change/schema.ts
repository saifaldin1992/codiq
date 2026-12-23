/** zod shapes for a change of sign-in address (ق-417). */
import { z } from "zod";

/** The token of one of the two mailed links. */
export const emailChangeConfirmSchema = z.object({ token: z.string().min(20).max(200) });
