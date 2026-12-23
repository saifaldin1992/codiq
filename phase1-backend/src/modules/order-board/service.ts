/**
 * Ideas study ع-2 — how many orders each status tab holds UNDER THE FILTERS ON SCREEN (dates,
 * search, tag, governorate, payment, channel, courier, product), so a tab's number is the number
 * of rows the merchant gets by opening it. The status itself is the one filter left out: the
 * counts are what the tabs choose between.
 *
 * Also the couriers this store has handed parcels to, so the courier filter offers names that
 * exist instead of a free-text box, and the delivery stages the store uses (ع-1).
 */
import { dbForStore } from "../../db/tenant-router.js";
import { ORDER_STATUSES } from "../../services/order-lifecycle.service.js";
import { orderExportFilter } from "../../services/orders/export-filter.js";
import {
  CODES_OWED,
  owedCodes,
  UNCONFIRMED,
  unconfirmed,
} from "../../services/orders/status-filter.js";
import { deliveryStageChoice } from "../delivery-stages/service.js";

const COURIER_FACET_LIMIT = 50;

export async function orderStatusCounts(storeId: string, query: Record<string, unknown>) {
  const filter = await orderExportFilter(storeId, { ...query, status: undefined });
  const db = await dbForStore(storeId);
  const [groups, owed, unasked, couriers, stages] = await Promise.all([
    db.storeOrder.groupBy({
      by: ["status"],
      where: { storeId, ...filter },
      _count: { _all: true },
    }),
    // ق-432: one more part of «بحاجة لإجراء», beside the statuses.
    db.storeOrder.count({ where: { AND: [{ storeId, ...filter }, owedCodes] } }),
    db.storeOrder.count({ where: { AND: [{ storeId, ...filter }, unconfirmed] } }), // ق-473
    db.storeOrder.findMany({
      where: { storeId, courierName: { not: null } },
      distinct: ["courierName"],
      select: { courierName: true },
      orderBy: { courierName: "asc" },
      take: COURIER_FACET_LIMIT,
    }),
    deliveryStageChoice(storeId), // ع-1: every stage's label, and which the store uses
  ]);
  const counts = Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0])) as Record<
    string,
    number
  >;
  for (const group of groups) counts[group.status] = group._count._all;
  counts[CODES_OWED] = owed;
  counts[UNCONFIRMED] = unasked;
  return {
    counts,
    total: groups.reduce((sum, group) => sum + group._count._all, 0),
    couriers: couriers
      .map((row) => row.courierName)
      .filter((name): name is string => typeof name === "string"),
    deliveryStages: stages.stages,
  };
}
