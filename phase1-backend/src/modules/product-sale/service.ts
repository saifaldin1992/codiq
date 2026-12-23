/**
 * Ideas study ك-4 — a product's scheduled sale. The three columns are all set or all empty
 * (products_sale_all_or_none) and codiq_live_price() applies the percentage only inside the
 * window, so ending a sale needs no job: the price simply comes back. Saving a new sale
 * replaces the old one; a window that has already closed is refused rather than stored dead.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStoreWrite } from "../../db/tenant-router.js";
import { LIVE } from "../../services/soft-delete/constants.js";
import {
  salePayload,
  saleWindow,
  type SaleColumns,
  type SaleInput,
} from "../../services/product-sale-fields.js";

async function writeSale(storeId: string, productId: string, data: SaleColumns) {
  const db = await dbForStoreWrite(storeId);
  const { count } = await db.product.updateMany({
    where: { id: productId, storeId, ...LIVE },
    data,
  });
  if (!count) throw new HttpError(404, "RESOURCE_NOT_FOUND", "المنتج غير موجود في هذا المتجر.");
  return { id: productId, sale: salePayload(data) };
}

export function setProductSale(storeId: string, productId: string, input: SaleInput) {
  const { startsAt, endsAt } = saleWindow(input);
  return writeSale(storeId, productId, {
    salePercent: input.percent,
    saleStartsAt: startsAt,
    saleEndsAt: endsAt,
  });
}

export function clearProductSale(storeId: string, productId: string) {
  return writeSale(storeId, productId, { salePercent: null, saleStartsAt: null, saleEndsAt: null });
}
