/**
 * Ideas study ك-4 — a product's scheduled sale as every payload reads it: the merchant's
 * editor, the storefront's list and product page. The price itself is codiq_live_price()'s.
 */
import { HttpError } from "../auth/auth.errors.js";

export type SaleColumns = {
  salePercent: number | null;
  saleStartsAt: Date | null;
  saleEndsAt: Date | null;
};

/** The product's sale as the editor and the storefront read it, or `null` for none. */
export function salePayload(product: SaleColumns) {
  if (product.salePercent === null || !product.saleStartsAt || !product.saleEndsAt) return null;
  return {
    percent: product.salePercent,
    startsAt: product.saleStartsAt,
    endsAt: product.saleEndsAt,
  };
}

/** When the sale runs at `now`, the instant it ends; otherwise `null`. */
export function liveSaleEndsAt(product: SaleColumns, now = new Date()): Date | null {
  const sale = salePayload(product);
  return sale && sale.startsAt <= now && sale.endsAt > now ? sale.endsAt : null;
}

/** The longest window, as the database's products_sale_window CHECK holds it. */
const MAX_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;

export type SaleInput = { percent: number; startsAt: string; endsAt: string };
/** The window as two instants, or the sentence that refuses it. */
export function saleWindow(input: SaleInput) {
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  const refuse = (message: string): never => {
    throw new HttpError(422, "PRODUCT_SALE_WINDOW", message);
  };
  if (endsAt <= startsAt) refuse("نهاية الخصم يجب أن تكون بعد بدايته.");
  if (endsAt.getTime() <= Date.now()) refuse("نهاية الخصم مضت؛ اختر وقتاً قادماً.");
  if (endsAt.getTime() - startsAt.getTime() > MAX_WINDOW_MS)
    refuse("مدّة الخصم المجدول ٩٠ يوماً على الأكثر.");
  return { startsAt, endsAt };
}
