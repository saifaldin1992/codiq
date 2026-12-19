/**
 * Decision ق-316 — the birthday a customer gives: a calendar date (`YYYY-MM-DD`) that exists,
 * no earlier than 1900 and not in the future; `null` takes it back.
 */
import { z } from "zod";

function realPastDate(value: string) {
  const day = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== value) return false;
  return value >= "1900-01-01" && day.getTime() <= Date.now();
}

export const birthdaySchema = z
  .object({
    birthDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "اكتب التاريخ بصيغة سنة-شهر-يوم.")
      .refine(realPastDate, "تاريخ الميلاد غير صحيح.")
      .nullable(),
  })
  .strict();
