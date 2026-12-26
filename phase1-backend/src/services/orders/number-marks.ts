/**
 * ق-515 — what is known of an order's number, for the store that took it: confirmed by a code,
 * passed without one, or said by its owner to be somebody else's doing. Nothing for an order placed
 * while no code was asked for.
 */
import { Prisma } from "@prisma/client";
import { dbForStore } from "../../db/tenant-router.js";
import { numberState } from "../phone-codes/number-owner.js";

export async function numberMarks(storeId: string, orderIds: string[]) {
  if (!orderIds.length) return new Map<string, null>();
  const db = await dbForStore(storeId);
  const rows = await db.orderPhoneCheck.findMany({
    where: { storeId, orderId: { in: orderIds } },
    select: { orderId: true, result: true, disputedAt: true },
  });
  return new Map(rows.map((row) => [row.orderId, numberState(row)]));
}

/** For a query over orders named `o`: leaves out those the number's owner said are not his. */
export const notDisputed = Prisma.sql`NOT EXISTS (
  SELECT 1 FROM order_phone_checks n WHERE n.order_id = o.id AND n.disputed_at IS NOT NULL)`;
