/**
 * Ideas study ج-1 — the body of an order the merchant enters by hand. Shapes only; what needs
 * the database (the price, the stock, the delivery table) is the service's.
 */
import { LANDMARK_MAX, LANDMARK_MIN } from "../../../../shared/storefront/landmark.js";
import { z } from "zod";
import { MAX_DELIVERY_RATE_IQD } from "../../services/delivery-rates.service.js";

/** How money reached the merchant directly — the database's own list (store_orders CHECK). */
const RECEIVED_METHODS = [
  "cash",
  "zaincash",
  "asiahawala",
  "fib",
  "qicard",
  "bank_transfer",
] as const;

const line = z
  .object({
    variantId: z.string().uuid(),
    quantity: z.number().int().min(1).max(999),
    /** Decision (4): off this line, up to its price — checked against the live price. */
    discountIqd: z.number().int().min(0).default(0),
  })
  .strict();

const address = z
  .object({
    governorate: z.string().trim().min(2).max(60),
    city: z.string().trim().max(80).optional(),
    landmark: z.string().trim().min(LANDMARK_MIN).max(LANDMARK_MAX), // ق-565
  })
  .strict();

export const manualOrderSchema = z
  .object({
    idempotencyKey: z.string().trim().min(8).max(200),
    customer: z
      .object({
        fullName: z.string().trim().min(2).max(120),
        phone: z.string().trim().min(4).max(32),
      })
      .strict(),
    fulfilment: z.enum(["delivery", "pickup"]).default("delivery"),
    address: address.optional(),
    items: z
      .array(line)
      .min(1)
      .max(100)
      .refine((items) => new Set(items.map((item) => item.variantId)).size === items.length, {
        message: "كلّ منتج مرّة واحدة في الطلب؛ زد كمّيّته بدل تكراره.",
      }),
    /** Decision (4): the governorate table's fee unless the merchant types another. */
    deliveryFeeIqd: z.number().int().min(0).max(MAX_DELIVERY_RATE_IQD).optional(),
    note: z.string().trim().max(500).optional(),
    /** ق-319: he saw the pre-order cap refuse it and takes it past the cap on purpose. */
    overPreorderCap: z.boolean().default(false),
    /** Decision (3): what the customer already paid him, and how. Absent means nothing yet. */
    received: z
      .object({ amountIqd: z.number().int().min(1), method: z.enum(RECEIVED_METHODS) })
      .strict()
      .optional(),
  })
  .strict()
  .refine((body) => body.fulfilment === "pickup" || body.address !== undefined, {
    message: "اكتب عنوان التوصيل، أو اختر «استلام من المتجر».",
    path: ["address"],
  });

export type ManualOrderInput = z.infer<typeof manualOrderSchema>;
