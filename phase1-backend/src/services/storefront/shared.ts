/**
 * Storefront — shared. Split verbatim from storefront.service.ts (review batch 2, ت-٣);
 * storefront.service.ts re-exports what it always exported.
 */
import crypto from "node:crypto";
import { LANDMARK_MAX, LANDMARK_MIN } from "../../../../shared/storefront/landmark.js";
import { fieldLabel } from "../field-labels.js";
import { HttpError } from "../../auth/auth.errors.js";
import type { OrderedLine } from "./order-lines.js";

const GUEST_CART_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export const MAX_CART_QUANTITY = 99;

export const CART_STATUS_ACTIVE = "active";

export type CartContext = { customerId?: string; guestToken?: string };

export type CheckoutInput = {
  idempotencyKey?: unknown;
  cartVersion?: unknown;
  addressId?: unknown;
  address?: unknown;
  paymentMethodCode?: unknown;
  couponCode?: unknown;
  note?: unknown;
  secondPhone?: unknown; // ق-526
  loyaltyPoints?: unknown;
  fulfilment?: unknown;
  /** ق-525: who collects a pick-up, when he is not the buyer on file. */
  contact?: unknown;
  platformCouponWalletId?: unknown;
  /** ق-464: the total the shopper pressed on; when it was sent, no other total is charged. */
  expectedTotalIqd?: unknown;
  /** ق-464: a guest's own cart (the token in his browser) — set by the guest door only. */
  guestCartToken?: string;
  /** Marketplace M13a: set by the market's checkout only. */
  marketPayment?: "card" | "instalments" | "partner";
  /** ق-300: set only by the market's checkout — the order pays the market's commission. */
  viaMarket?: boolean;
  /** ق-543: set only by the market's checkout — its cart's lines, an option once per add-ons. */
  marketLines?: OrderedLine[];
  /** ق-515: whether his number was confirmed by a code — answered by the door he ordered at. */
  phoneResult?: "confirmed" | "unconfirmed";
};

export function hash(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function randomGuestToken() {
  return crypto.randomBytes(32).toString("base64url");
}

export function nowPlusGuestLifetime() {
  return new Date(Date.now() + GUEST_CART_LIFETIME_MS);
}

export function requiredText(value: unknown, field: string, max = 500) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw new HttpError(400, "INVALID_ADDRESS", `${fieldLabel(field)}: اكتبه كاملاً.`);
  return value.trim();
}

/** ق-565: «أقرب نقطة دالة», which every delivery needs. */
export function landmarkText(value: unknown) {
  const text = typeof value === "string" ? value.trim() : "";
  const say = (words: string) =>
    new HttpError(400, "INVALID_ADDRESS", `${fieldLabel("landmark")}: ${words}`);
  if (text.length < LANDMARK_MIN) throw say("اكتبها ليصل إليك المندوب.");
  if (text.length > LANDMARK_MAX) throw say(`حتى ${LANDMARK_MAX} حرف.`);
  return text;
}

export function quantity(value: unknown) {
  const parsed = Number(value ?? 1);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_CART_QUANTITY)
    throw new HttpError(
      422,
      "INVALID_CART_QUANTITY",
      `الكمية عدد صحيح من 1 إلى ${MAX_CART_QUANTITY}.`
    );
  return parsed;
}

export function expectedCartVersion(value: unknown) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1)
    throw new HttpError(
      400,
      "INVALID_CART_VERSION",
      "نسخة السلة غير صالحة. حدّث الصفحة ثم أعد المحاولة."
    );
  return parsed;
}

export function idempotencyKey(value: unknown) {
  if (typeof value !== "string" || value.length < 16 || value.length > 200)
    throw new HttpError(
      400,
      "INVALID_IDEMPOTENCY_KEY",
      "مفتاح الطلب (Idempotency-Key) بين 16 و200 حرف."
    );
  return value;
}

export function isAvailable(stockQuantity: number, reservedQuantity: number | undefined) {
  return stockQuantity - (reservedQuantity ?? 0) > 0;
}
