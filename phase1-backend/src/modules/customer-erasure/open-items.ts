/**
 * What must be finished before an account can be deleted: whatever still needs to know who he is —
 * an order on its way, a return the store has not answered, a payment being made, a prize on the
 * road. Everything else is let go with him.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";

/** Said to the customer himself. */
const REFUSALS = {
  orders: ["ACCOUNT_HAS_OPEN_ORDER", "عندك طلب لم يكتمل بعد. استلمه أو ألغِه، ثم احذف حسابك."],
  returns: [
    "ACCOUNT_HAS_OPEN_RETURN",
    "عندك طلب إرجاع ينتظر ردّ المتجر. انتظر الردّ أو اسحبه، ثم احذف حسابك.",
  ],
  payments: ["ACCOUNT_HAS_OPEN_PAYMENT", "عندك دفعة لم تكتمل بعد. حاول بعد دقائق، ثم احذف حسابك."],
  prizes: ["ACCOUNT_HAS_OPEN_PRIZE", "عندك جائزة في الطريق إليك. استلمها، ثم احذف حسابك."],
} as const;

/** Said to the merchant who deletes a customer of his (ق-505); the other two are the market's. */
const TO_THE_STORE: Partial<Record<keyof typeof REFUSALS, string>> = {
  orders: "لهذا الزبون طلب لم يكتمل بعد. أكمله أو ألغِه، ثم احذف بياناته.",
  returns: "لهذا الزبون طلب إرجاع ينتظر ردّك. أجبه، ثم احذف بياناته.",
};

export async function assertNothingOpen(
  tx: Prisma.TransactionClient,
  customerIds: string[],
  shopperId: string | null,
  byTheStore = false
) {
  const [open] = await tx.$queryRaw<Record<keyof typeof REFUSALS, boolean>[]>`
    SELECT
      EXISTS (SELECT 1 FROM store_orders WHERE customer_id = ANY(${customerIds}::uuid[])
        AND status IN ('new', 'processing', 'preparation', 'out_for_delivery')) AS orders,
      EXISTS (SELECT 1 FROM return_requests WHERE customer_id = ANY(${customerIds}::uuid[])
        AND status = 'requested') AS returns,
      EXISTS (SELECT 1 FROM market_payments WHERE shopper_id = ${shopperId}::uuid
        AND (status IN ('pending', 'code_sent', 'adjusting')
             OR (status = 'approved' AND order_id IS NULL)))
      OR EXISTS (SELECT 1 FROM checkout_tokens WHERE shopper_id = ${shopperId}::uuid
        AND status = 'using') AS payments,
      EXISTS (SELECT 1 FROM wheel_wins WHERE shopper_id = ${shopperId}::uuid
        AND status = 'shipping') AS prizes`;
  for (const what of Object.keys(REFUSALS) as (keyof typeof REFUSALS)[]) {
    const [code, message] = REFUSALS[what];
    if (open[what]) throw new HttpError(409, code, (byTheStore && TO_THE_STORE[what]) || message);
  }
}
