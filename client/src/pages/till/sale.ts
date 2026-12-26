/** ق-135, ق-142 — one sale as the till writes it down, and what the screen says once it is kept. */
import type { Slip } from "@/components/till-paper/SaleSlip";
import type { getTillQueue, QueueRecord } from "@/lib/till-queue";
import {
  type CartLine,
  type CatalogProduct,
  type DoneSale,
  lineLabel,
  type PosDevice,
} from "./shared";

export type SoldLine = {
  variantId: string;
  quantity: number;
  unitPriceIqd: number;
  /** ق-479: a product removed before the sale arrives is recorded by this name. */
  name: string;
};
type Outcome = Awaited<ReturnType<ReturnType<typeof getTillQueue>["confirmEnqueue"]>>;
type Kept = Extract<Outcome, { kind: "confirmed" | "queued" }>;

export const soldLinesOf = (cart: CartLine[]): SoldLine[] =>
  cart.map((line) => ({
    variantId: line.variantId,
    quantity: line.quantity,
    unitPriceIqd: line.unitPriceIqd,
    name: lineLabel(line.productName, line.variantName).slice(0, 400),
  }));

/**
 * ENQUEUE-THEN-SEND. deviceReportedAt is the confirm click — the moment cash changes hands — and
 * lives inside the persisted payload string, which every retry resends VERBATIM: the server
 * fingerprint hashes the lines in array order, so recomputing at flush time would turn an honest
 * retry into a terminal 409.
 */
export function saleRecord(sale: {
  ticketId: string;
  cart: CartLine[];
  soldLines: SoldLine[];
  discount: number;
  total: number;
  received: number;
  receiptNumber: number;
  device: PosDevice;
  cashier: string;
  ownerKey: QueueRecord["ownerKey"];
}): QueueRecord {
  const { ticketId, device, cart, soldLines, discount, total, received, ownerKey } = sale;
  const { receiptNumber, cashier } = sale;
  const deviceId = device.id;
  const number = `POS-${device.deviceShort}-${receiptNumber}`;
  return {
    ticketId,
    deviceId,
    payload: JSON.stringify({
      deviceId,
      ticketId,
      lines: soldLines,
      discountIqd: discount,
      totalIqd: total,
      receiptNumber,
      deviceReportedAt: new Date().toISOString(),
    }),
    state: "pending",
    createdAt: Date.now(),
    attempts: 0,
    lastError: null,
    labels: cart.map((line) => ({
      variantId: line.variantId,
      label: lineLabel(line.productName, line.variantName),
    })),
    totalIqd: total,
    changeDue: Math.max(0, received - total),
    receipt: { number, receivedIqd: received, cashier, device: device.label },
    result: null,
    ownerKey,
  };
}

/** The sale's number: the server's once it answered, and until then the one on the paper. */
export const numberOf = (record: QueueRecord) =>
  record.result?.orderNumber ?? record.receipt?.number ?? "";

/** What the paper says, from the sale as it was kept: a second copy is the first one again. */
export function slipOf(record: QueueRecord): Slip {
  const sale = JSON.parse(record.payload) as { lines: SoldLine[]; discountIqd: number };
  return {
    number: numberOf(record),
    at: record.createdAt,
    cashier: record.receipt?.cashier ?? "",
    device: record.receipt?.device ?? "",
    lines: sale.lines,
    discountIqd: sale.discountIqd,
    totalIqd: record.totalIqd,
    receivedIqd: record.receipt?.receivedIqd ?? 0,
  };
}

/** Reads the QUEUE RECORD, never the live cart — a flushed or replayed ticket has no cart. */
export function doneSale(record: QueueRecord, outcome: Kept): DoneSale {
  const money = { totalIqd: record.totalIqd, changeDue: record.changeDue, record };
  if (outcome.kind === "queued")
    return {
      orderNumber: null,
      replayed: false,
      shortfalls: [],
      ...money,
      queuedAt: record.createdAt,
    };
  const labelOf = (variantId: string) =>
    record.labels.find((entry) => entry.variantId === variantId)?.label ?? variantId;
  return {
    orderNumber: outcome.result.orderNumber,
    replayed: outcome.result.replayed,
    shortfalls: outcome.result.shortfalls.map((entry) => ({
      ...entry,
      label: labelOf(entry.variantId),
    })),
    ...money,
    queuedAt: null,
  };
}

/** The shelf after a sale: never below zero, for an out-of-stock unit stays sellable. */
export function stockAfter(products: CatalogProduct[], soldLines: SoldLine[]): CatalogProduct[] {
  return products.map((product) => ({
    ...product,
    variants: product.variants.map((variant) => {
      let sold = 0;
      for (const line of soldLines) {
        if (line.variantId === variant.id) sold += line.quantity;
      }
      return sold
        ? { ...variant, stockQuantity: Math.max(0, variant.stockQuantity - sold) }
        : variant;
    }),
  }));
}
