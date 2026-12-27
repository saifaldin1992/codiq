/** zod shapes for the market cart and checkout. */
import { z } from "zod";

const addonIds = z
  .array(z.string().uuid())
  .max(20)
  // ق-543: in one order — a line of the cart is an option and this list, compared as written.
  .transform((ids) => Array.from(new Set(ids)).sort());

export const addItemSchema = z
  .object({
    productId: z.string().uuid().optional(),
    variantId: z.string().uuid().optional(),
    quantity: z.number().int().min(1).max(99).default(1),
    addonIds: addonIds.default([]),
  })
  .refine((value) => value.productId || value.variantId, {
    message: "اختر المنتج",
    path: ["productId"],
  });

export const updateItemSchema = z.object({
  quantity: z.number().int().min(1).max(99).optional(),
  variantId: z.string().uuid().optional(),
  addonIds: addonIds.optional(),
});

export const summaryQuerySchema = z.object({
  addressId: z.string().uuid().optional(),
  fulfilment: z.enum(["delivery", "pickup"]).optional().default("delivery"),
  coupon: z.string().trim().max(40).optional(),
  platformCoupon: z.string().uuid().optional(),
});

const MARKET_NOTE_MAX = 470;

/** ق-525: the name and number a store calls when he comes for his order. */
const contact = z.object({
  recipientName: z.string().trim().min(2, "اكتب اسم المستلم").max(240),
  phoneContact: z.string().trim().min(1, "اكتب رقم الهاتف").max(40),
});

export const placeOrderSchema = z.object({
  contact: contact.nullable().optional(),
  addressId: z.string().uuid().optional(), // ق-318: an all-digital cart goes nowhere
  fulfilment: z.enum(["delivery", "pickup"]).default("delivery"),
  paymentMethodCode: z.string().trim().min(1).max(40).default("cod"),
  couponCode: z.string().trim().max(40).nullable().optional(),
  // The order's note holds 500; the address's alternate number rides in front of the shopper's
  // words («رقم بديل: 07… — », 24 characters), so his share is 470 (platform review 3).
  note: z.string().trim().max(MARKET_NOTE_MAX).nullable().optional(),
  secondPhone: z.string().trim().max(40).nullable().optional(), // ق-526
  platformCouponWalletId: z.string().uuid().nullable().optional(),
  /** Marketplace M13a: the plan the lender's code approves (market_instalments only). */
  instalmentPaymentId: z.string().uuid().nullable().optional(),
  instalmentCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "الرمز ستة أرقام")
    .nullable()
    .optional(),
});

/** Marketplace M13a: open an instalment plan for this store's part of the cart. */
export const instalmentStartSchema = z.object({
  lender: z.string().trim().min(1).max(40),
  months: z.number().int().min(2).max(36),
  addressId: z.string().uuid().optional(),
  fulfilment: z.enum(["delivery", "pickup"]).default("delivery"),
  couponCode: z.string().trim().max(40).nullable().optional(),
  platformCouponWalletId: z.string().uuid().nullable().optional(),
});
