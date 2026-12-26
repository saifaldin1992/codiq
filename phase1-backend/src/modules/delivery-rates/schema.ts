import { z } from "zod";

/** The most an order may total, so the most the amount can ask for. */
const MAX_AMOUNT_IQD = 2_000_000_000;

/** ق-524 — «توصيل مجاني فوق مبلغ»: the amount, or null for none. */
export const freeDeliverySchema = z
  .object({ fromIqd: z.number().int().min(1).max(MAX_AMOUNT_IQD).nullable() })
  .strict();

/** ق-526 — «شروط الطلب»: the least an order comes to, or null, and the two optional boxes. */
export const orderTermsSchema = z
  .object({
    minOrderIqd: z.number().int().min(1).max(MAX_AMOUNT_IQD).nullable(),
    askSecondPhone: z.boolean(),
    askOrderNote: z.boolean(),
  })
  .strict();

/** ق-525 — «استلام من المتجر»: on only with a place on the map to come to. */
export const pickupSchema = z
  .object({
    enabled: z.boolean(),
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
    addressLine: z.string().trim().max(200).nullable(),
  })
  .strict()
  .refine((value) => (value.latitude === null) === (value.longitude === null), {
    message: "خطّ العرض وخطّ الطول معاً",
    path: ["latitude"],
  })
  .refine((value) => !value.enabled || value.latitude !== null, {
    message: "حدّد موقع المتجر على الخريطة أوّلاً",
    path: ["enabled"],
  });
