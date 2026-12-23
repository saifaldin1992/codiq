/**
 * ق-469 — a store's order numbers: 1001, then the next, each store for itself. The till's receipts
 * keep their own numbers (`pos.service.ts`): a till without a network cannot ask for the next one.
 *
 * Call it last, right before the order is written: the store's counter stays locked until the
 * transaction ends, and whoever waits for it must hold nothing this order still needs.
 */
import type { Prisma } from "@prisma/client";

const BEFORE_FIRST = 1000;

export async function nextOrderNumber(
  tx: Prisma.TransactionClient,
  storeId: string
): Promise<string> {
  const [next] = await tx.$queryRaw<{ number: number }[]>`
    UPDATE store_order_counters SET last_number = last_number + 1
     WHERE store_id = ${storeId}::uuid
    RETURNING last_number AS number`;
  if (next) return String(next.number);
  // The store's first: after any short number its orders already carry.
  const [first] = await tx.$queryRaw<{ number: number }[]>`
    INSERT INTO store_order_counters AS counter (store_id, last_number)
    SELECT ${storeId}::uuid, 1 + GREATEST(${BEFORE_FIRST}::int, max(order_number::int))
      FROM store_orders
     WHERE store_id = ${storeId}::uuid AND order_number ~ '^[1-9][0-9]{3,8}$'
        ON CONFLICT (store_id) DO UPDATE SET last_number = counter.last_number + 1
    RETURNING last_number AS number`;
  return String(first.number);
}
