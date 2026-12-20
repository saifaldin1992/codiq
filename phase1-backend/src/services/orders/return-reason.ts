/**
 * ق-365 — the reason an order came back: required on «→ returned», chosen from the shared list
 * (shared/orders/return-reasons.ts) for the stage it happens at. Only a code is accepted, never a
 * typed sentence: a reason that cannot be counted is a reason the delivery record cannot use.
 *
 * `return_request` is the one code outside the menu: the return the customer asked for and the
 * shop approved (return-request.service.ts). It never counts against the customer.
 */
import { HttpError } from "../../auth/auth.errors.js";
import {
  RETURN_REQUEST_REASON,
  returnReasonsFrom,
} from "../../../../shared/orders/return-reasons.js";

/** The code stored on the event: null for every edge but «→ returned». */
export function returnReasonFor(toStatus: string, fromStatus: string, value: unknown) {
  if (toStatus !== "returned") return null;
  if (value === undefined || value === null || value === "")
    throw new HttpError(
      422,
      "RETURN_REASON_REQUIRED",
      "اختر سبب الإرجاع من القائمة قبل تحويل الطلب إلى «مُرجَع»."
    );
  if (value === RETURN_REQUEST_REASON) return value;
  if (typeof value !== "string" || !(returnReasonsFrom(fromStatus) as string[]).includes(value))
    throw new HttpError(
      422,
      "INVALID_RETURN_REASON",
      "سبب الإرجاع غير موجود في القائمة لهذه المرحلة من الطلب."
    );
  return value;
}
