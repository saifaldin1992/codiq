/**
 * Ideas study ج-10 — the store's own couriers. A name is 1–120 characters (the order's courier
 * field holds the same); the phone is optional and stored in E.164; governorates are keys from
 * services/governorates.ts, at most the nineteen.
 */
import { z } from "zod";
import { toE164 } from "../../auth/contact-normalize.js";
import { GOVERNORATE_KEYS } from "../../services/governorates.js";

const phone = z.union([z.string().trim().max(30), z.null()]).transform((value, context) => {
  if (value === null || value === "") return null;
  const e164 = toE164(value);
  if (!e164) context.addIssue({ code: "custom", message: "اكتب رقم الهاتف هكذا: 07XXXXXXXXX" });
  return e164;
});

export const storeCourierSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: phone.optional().default(null),
  governorates: z
    .array(z.string().refine((key) => GOVERNORATE_KEYS.includes(key)))
    .max(18)
    .default([])
    .transform((keys) => Array.from(new Set(keys))),
});

export const courierParamsSchema = z.object({ courierId: z.string().uuid() }).passthrough();
