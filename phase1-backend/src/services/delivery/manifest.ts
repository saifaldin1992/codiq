/**
 * Delivery and cash on delivery — manifest. Split verbatim from delivery.service.ts
 * (review batch 4, ت-٥); delivery.service.ts re-exports what it always exported.
 */
import { CSV_UTF8_BOM, csvLine, csvGuardedLine, type RowWriter } from "../csv.js";
import { prisma } from "../../db/prisma.js";
import { governorateLabel } from "../../../../shared/geo/governorates.js";
import { orderStatusLabel } from "../field-labels.js";
import { keysetWhere } from "../list-page.js";
import { windowFrom, MANIFEST_PAGE_SIZE, deliverySelect, cashAtDoorIqd } from "./fields.js";

const MANIFEST_CSV_COLUMNS = [
  "order_number",
  "handed_over_at",
  "courier_name",
  "tracking_number",
  "customer_name",
  "recipient_phone",
  "shipping_governorate",
  "shipping_address_line1",
  "shipping_address_line2",
  "cod_amount_iqd",
  "status",
  "customer_note",
  "shipping_landmark", // ق-470: last, for whoever reads the file by its columns' places
  "second_phone", // ق-526
] as const;

/** One parcel's manifest row — the cash column is what the door pays (review batch 4, م-٢). */
function manifestLine(order: {
  orderNumber: string;
  status: string;
  customerName: string;
  recipientPhone: string | null;
  secondPhone: string | null;
  shippingGovernorate: string | null;
  shippingAddressLine1: string | null;
  shippingAddressLine2: string | null;
  shippingLandmark: string | null;
  totalIqd: number;
  deliveryFeeIqd: number;
  paymentMethodCode: string;
  receivedIqd: number;
  customerNote: string | null;
  courierName: string | null;
  trackingNumber: string | null;
  handedOverAt: Date | null;
}) {
  return csvGuardedLine([
    order.orderNumber,
    order.handedOverAt?.toISOString() ?? "",
    order.courierName ?? "",
    order.trackingNumber ?? "",
    order.customerName,
    order.recipientPhone ?? "",
    order.shippingGovernorate ? governorateLabel(order.shippingGovernorate) : "",
    order.shippingAddressLine1 ?? "",
    order.shippingAddressLine2 ?? "",
    cashAtDoorIqd(order),
    orderStatusLabel(order.status),
    order.customerNote ?? "",
    order.shippingLandmark ?? "",
    order.secondPhone ?? "",
  ]);
}

/**
 * The manifest: one row per parcel handed over in the window, with the cash the
 * courier is to collect. Streamed the way `exportOrdersCsv` streams — BOM,
 * header, then pages walked on a `(handedOverAt, id)` keyset — the order the parcels
 * went out, which is how a courier reads a manifest — because a busy store hands
 * over hundreds of parcels a day and a file assembled in memory is the kind of
 * thing that works until the day it matters.
 */
export async function courierManifestCsv(
  storeId: string,
  query: Record<string, unknown>,
  write: RowWriter
): Promise<{ rows: number }> {
  const { from, to, courier } = windowFrom(query);
  await write(CSV_UTF8_BOM + csvLine(MANIFEST_CSV_COLUMNS));
  let rows = 0;
  let cursor: { handedOverAt: Date; id: string } | undefined;
  for (;;) {
    const page = await prisma.storeOrder.findMany({
      where: {
        storeId,
        handedOverAt: { gte: from, lte: to },
        ...(courier ? { courierName: courier } : {}),
        ...keysetWhere(
          "handedOverAt",
          "desc",
          cursor && { value: cursor.handedOverAt.toISOString(), id: cursor.id }
        ),
      },
      orderBy: [{ handedOverAt: "desc" }, { id: "desc" }],
      take: MANIFEST_PAGE_SIZE,
      select: {
        id: true,
        orderNumber: true,
        createdAt: true,
        status: true,
        customerName: true,
        recipientPhone: true,
        secondPhone: true,
        shippingGovernorate: true,
        shippingAddressLine1: true,
        shippingAddressLine2: true,
        shippingLandmark: true,
        totalIqd: true,
        deliveryFeeIqd: true,
        paymentMethodCode: true,
        receivedIqd: true,
        customerNote: true,
        ...deliverySelect,
      },
    });
    for (const order of page) {
      rows += 1;
      await write(manifestLine(order));
    }
    if (page.length < MANIFEST_PAGE_SIZE) break;
    const last = page[page.length - 1]!;
    cursor = { handedOverAt: last.handedOverAt!, id: last.id };
  }
  return { rows };
}
