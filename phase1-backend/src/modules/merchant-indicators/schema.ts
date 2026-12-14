/** ج-3: the late-order days, Baghdad and elsewhere — whole days, 1 to 60 (as the database). */
import { z } from "zod";

const days = z.number().int().min(1).max(60);

export const lateOrderDaysSchema = z.object({ baghdadDays: days, otherDays: days }).strict();
