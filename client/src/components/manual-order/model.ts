/**
 * Ideas study ج-1 — the manual order's draft and its arithmetic, kept out of the form so the
 * numbers the merchant reads are the numbers the server is sent. The server re-reads every price
 * under its own lock; these are what he sees while typing.
 */
import type { Product, Variant } from "../order-workspace/product-filter";
import { livePriceIqd, type PriceCut } from "@shared/merchant/live-price";
import { optionName } from "@shared/orders/option-name";

export const RECEIVED_METHODS = [
  "cash",
  "zaincash",
  "asiahawala",
  "fib",
  "qicard",
  "bank_transfer",
] as const;
export type ReceivedMethod = (typeof RECEIVED_METHODS)[number];

export type Line = {
  variantId: string;
  productName: string;
  variantName: string | null;
  /** The list price and what runs off it: `linePrice` is what the server will read now. */
  listIqd: number;
  cuts?: PriceCut[];
  stock: number;
  quantity: number;
  discountIqd: number;
};

/** ق-557 — the price of one, a sale that starts or ends while the form is open included. */
export const linePrice = (line: Line) => livePriceIqd(line.listIqd, line.cuts);

export type Draft = {
  fullName: string;
  phone: string;
  fulfilment: "delivery" | "pickup";
  /** Empty until he chooses: no governorate is guessed for him. */
  governorate: string;
  city: string;
  landmark: string;
  /** Empty: the governorate table decides (decision 4). */
  fee: string;
  receivedIqd: string;
  receivedMethod: ReceivedMethod;
  note: string;
  lines: Line[];
};

export function emptyDraft(): Draft {
  return {
    fullName: "",
    phone: "",
    fulfilment: "delivery",
    governorate: "",
    city: "",
    landmark: "",
    fee: "",
    receivedIqd: "",
    receivedMethod: "cash",
    note: "",
    lines: [],
  };
}

/** A picked variant joins the lines, or adds one to its quantity when it is already there. */
export function withVariant(lines: Line[], product: Product, variant: Variant): Line[] {
  const existing = lines.find((line) => line.variantId === variant.id);
  if (existing)
    return lines.map((line) =>
      line === existing ? { ...line, quantity: line.quantity + 1 } : line
    );
  const line: Line = {
    variantId: variant.id,
    productName: product.name,
    variantName: optionName(variant, product),
    listIqd: variant.priceIqd ?? 0,
    cuts: product.cuts,
    stock: variant.stockQuantity ?? 0,
    quantity: 1,
    discountIqd: 0,
  };
  return [...lines, line];
}

const whole = (text: string) => {
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
};

/** The figures under the form: the table's fee stands in until the merchant types one. */
export function totalsOf(draft: Draft, tableFee: number | null) {
  const subtotal = draft.lines.reduce((sum, line) => sum + linePrice(line) * line.quantity, 0);
  const discount = draft.lines.reduce((sum, line) => sum + line.discountIqd, 0);
  const fee =
    draft.fulfilment === "pickup" ? 0 : draft.fee.trim() ? whole(draft.fee) : (tableFee ?? 0);
  const total = subtotal - discount + fee;
  const received = whole(draft.receivedIqd);
  return { subtotal, discount, fee, total, received, remaining: Math.max(0, total - received) };
}

/** The request body (modules/manual-orders/schema.ts), with nothing the merchant left empty. */
export function bodyOf(draft: Draft, idempotencyKey: string) {
  const received = whole(draft.receivedIqd);
  const delivery = draft.fulfilment === "delivery";
  return {
    idempotencyKey,
    customer: { fullName: draft.fullName.trim(), phone: draft.phone.trim() },
    fulfilment: draft.fulfilment,
    ...(delivery
      ? {
          address: {
            governorate: draft.governorate,
            landmark: draft.landmark.trim(),
            ...(draft.city.trim() ? { city: draft.city.trim() } : {}),
          },
        }
      : {}),
    items: draft.lines.map((line) => ({
      variantId: line.variantId,
      quantity: line.quantity,
      discountIqd: line.discountIqd,
    })),
    ...(delivery && draft.fee.trim() ? { deliveryFeeIqd: whole(draft.fee) } : {}),
    ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
    ...(received ? { received: { amountIqd: received, method: draft.receivedMethod } } : {}),
  };
}
