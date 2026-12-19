/** ق-315: the store's return window — whole days after delivery, 1 to 15 (the finance window). */
import { z } from "zod";
import { RETURN_REVERSAL_WINDOW_DAYS } from "../../services/finance/ledger.js";

export const returnWindowSchema = z
  .object({ windowDays: z.number().int().min(1).max(RETURN_REVERSAL_WINDOW_DAYS) })
  .strict();
