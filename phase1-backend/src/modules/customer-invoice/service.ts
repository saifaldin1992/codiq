/**
 * Ideas study ج-8 / B-21 — the customer's copy of the invoice the merchant prints: the same
 * store header and the same customizer choices, built by the same `orderPrintSheet`, so the two
 * can never disagree.
 *
 * What the customer gets is the invoice and nothing else from the print sheet: no picking list,
 * no batch totals, and not the courier or the waybill — those are the merchant's working notes.
 * An order that was cancelled or rejected was never sold, so it has no invoice.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore } from "../../db/tenant-router.js";
import { orderPrintSheet } from "../../services/order-print.service.js";

const NOT_INVOICED = new Set(["cancelled", "rejected"]);

export async function customerInvoice(storeId: string, customerId: string, orderId: string) {
  const db = await dbForStore(storeId);
  // Another customer's order, another store's, and a malformed id all read as «not found».
  const own = /^[0-9a-f-]{36}$/i.test(orderId)
    ? await db.storeOrder.findFirst({
        where: { id: orderId, storeId, customerId },
        select: { id: true, status: true },
      })
    : null;
  if (!own) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الطلب غير موجود.");
  if (NOT_INVOICED.has(own.status))
    throw new HttpError(409, "ORDER_NOT_INVOICED", "لا فاتورة لطلب أُلغي أو رُفض.");
  const sheet = await orderPrintSheet(storeId, [own.id]);
  const { courierName: _c, trackingNumber: _t, handedOverAt: _h, ...order } = sheet.orders[0];
  return { store: sheet.store, invoice: sheet.invoice, order };
}
