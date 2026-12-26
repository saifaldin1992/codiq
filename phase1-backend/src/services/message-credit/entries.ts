/**
 * ق-516 — «أين ذهب رصيدي؟»: a merchant's credit line by line, newest first. A code that was not
 * delivered took nothing, so neither it nor its return is shown. An order's code is named by the
 * order it opened while the code itself is kept (30 days, retention.ts).
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { dbForStore } from "../../db/tenant-router.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "../list-page.js";

const KIND = "message_credit";
/** He types the code within its ten minutes; the order goes with it. */
const ORDER_WITHIN = Prisma.sql`interval '1 hour'`;

const LINE = {
  ...{ id: true, storeId: true, kind: true, channel: true, codeId: true, createdAt: true },
  ...{ monthlyDelta: true, extraDelta: true, amountIqd: true },
} satisfies Prisma.MessageCreditEntrySelect;
type Line = Prisma.MessageCreditEntryGetPayload<{ select: typeof LINE }>;

/** Code → the number of the order it opened. */
async function ordersOf(storeId: string, codeIds: string[]) {
  const db = await dbForStore(storeId);
  return db.$queryRaw<Array<{ codeId: string; orderNumber: string }>>`
    SELECT pc.id AS "codeId", first.order_number AS "orderNumber"
      FROM phone_codes pc
      JOIN LATERAL (
        SELECT o.order_number FROM customers c JOIN store_orders o ON o.customer_id = c.id
         WHERE c.store_id = pc.store_id AND c.phone_normalized = pc.destination
           AND o.store_id = pc.store_id AND o.created_at >= pc.created_at
           AND o.created_at < pc.created_at + ${ORDER_WITHIN}
         ORDER BY o.created_at LIMIT 1) first ON true
     WHERE pc.store_id = ${storeId}::uuid AND pc.id = ANY(${codeIds}::uuid[])`;
}

async function orderNumbers(lines: Line[]) {
  const byStore = new Map<string, string[]>();
  for (const { kind, storeId, codeId } of lines)
    if (kind === "order_code" && storeId && codeId)
      byStore.set(storeId, [...(byStore.get(storeId) ?? []), codeId]);
  const found = await Promise.all(Array.from(byStore, ([store, codes]) => ordersOf(store, codes)));
  return new Map(found.flat().map((row) => [row.codeId, row.orderNumber]));
}

export async function creditEntries(
  merchantId: string,
  query: { cursor?: string; limit?: unknown; channel?: "whatsapp" | "sms" }
) {
  const limit = parseListLimit(query.limit);
  const cursor = await readListCursor(KIND, query.cursor);
  const rows = await prisma.messageCreditEntry.findMany({
    where: {
      ...{ merchantId, kind: { not: "returned" }, returned: { is: null } },
      ...(query.channel ? { channel: query.channel } : {}),
      ...keysetWhere("createdAt", "desc", cursor),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: LINE,
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(KIND, last.createdAt, last.id)
  );
  const orders = await orderNumbers(page);
  const entries = page.map((line) => ({
    ...{ id: line.id, kind: line.kind, channel: line.channel, createdAt: line.createdAt },
    units: line.monthlyDelta + line.extraDelta,
    amountIqd: line.amountIqd,
    orderNumber: (line.codeId && orders.get(line.codeId)) || null,
  }));
  return { entries, nextCursor };
}
