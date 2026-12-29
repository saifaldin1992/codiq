/**
 * zod shapes for the market shopper's account. Phone numbers are normalized in the service, where
 * the rule lives.
 */
import { z } from "zod";
import { LANDMARK_MAX, LANDMARK_MIN } from "../../../../shared/storefront/landmark.js";
import { readCodeSchema, sendCodeSchema } from "../phone-codes/schema.js";

const phone = z.string().trim().min(8).max(20);

// The password FLOOR lives in `createPasswordHash` alone; here only the shape and a ceiling.
const password = z.string().min(1).max(200);

export const registerSchema = z.object({
  phone,
  fullName: z.string().trim().min(2).max(80),
  email: z
    .union([z.literal(""), z.string().trim().max(254).email("البريد الإلكترونيّ غير صحيح")])
    .optional(),
  password,
});
export const loginSchema = z.object({ phone, password });
export const recoveryCodeSchema = sendCodeSchema.pick({ channel: true }).extend({ phone });
export const recoverSchema = readCodeSchema.pick({ code: true }).extend({ phone, password });
export const confirmEmailSchema = z.object({ token: z.string().min(20).max(200) });

export const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(80).nullable(),
  email: z.string().trim().max(254).email("البريد الإلكترونيّ غير صحيح").nullable(),
  gender: z.enum(["male", "female"]).nullable(),
  interests: z
    .array(z.number().int().positive())
    .max(30)
    .transform((ids) => Array.from(new Set(ids))),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const addressSchema = z
  .object({
    label: z.string().trim().min(1).max(40),
    recipientName: z.string().trim().min(2).max(80),
    phone,
    altPhone: phone.nullable(),
    governorateKey: z.string().trim().min(1).max(40),
    districtId: z.number().int().positive(),
    addressLine: z.string().trim().min(LANDMARK_MIN).max(LANDMARK_MAX), // «أقرب نقطة دالة»
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
    isDefault: z.boolean().optional(),
  })
  .refine((value) => (value.latitude === null) === (value.longitude === null), {
    message: "خطّ العرض وخطّ الطول معاً",
    path: ["latitude"],
  });
export type AddressInput = z.infer<typeof addressSchema>;
