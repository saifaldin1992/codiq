/**
 * ق-546 — what a shopper reads of his own order, named field by field: at the checkout's answer
 * and on his order's page alike. A column added to an order is the store's until it is named here.
 */
import type { Prisma } from "@prisma/client";

const LINE = {
  id: true,
  productName: true,
  variantId: true,
  variantName: true,
  sku: true,
  quantity: true,
  unitPriceIqd: true,
  lineTotalIqd: true,
} satisfies Prisma.OrderItemSelect;

const EVENT = {
  fromStatus: true,
  toStatus: true,
  createdAt: true,
} satisfies Prisma.OrderStatusEventSelect;

const FIELDS = {
  id: true,
  orderNumber: true,
  status: true,
  statusUpdatedAt: true,
  createdAt: true,
  fulfilment: true,
  // Every money term of what he pays (ق-205), in the order his page adds them up.
  subtotalIqd: true,
  deliveryFeeIqd: true,
  discountIqd: true,
  couponCode: true,
  loyaltyPointsSpent: true,
  loyaltyDiscountIqd: true,
  platformDiscountIqd: true,
  totalIqd: true,
  paymentMethodCode: true,
  paymentStatus: true,
  prescriptionStatus: true,
  // What he wrote himself.
  customerName: true,
  customerEmail: true,
  customerNote: true,
  recipientPhone: true,
  secondPhone: true,
  shippingGovernorate: true,
  shippingAddressLine1: true,
  shippingAddressLine2: true,
  shippingLandmark: true,
} satisfies Prisma.StoreOrderSelect;

export const CUSTOMER_ORDER_SELECT = {
  ...FIELDS,
  items: { select: LINE },
  statusEvents: { select: EVENT, orderBy: { createdAt: "asc" } },
} satisfies Prisma.StoreOrderSelect;

type Whole = Prisma.StoreOrderGetPayload<{ include: { items: true; statusEvents: true } }>;

function only<Row extends object, Key extends keyof Row>(row: Row, named: Record<Key, true>) {
  const kept = Object.entries(row).filter(([name]) => Object.hasOwn(named, name));
  return Object.fromEntries(kept) as Pick<Row, Key>;
}

/** The same answer of an order already read whole, as the checkout leaves it. */
export const customerOrderView = (order: Whole) => ({
  ...only(order, FIELDS),
  items: order.items.map((line) => only(line, LINE)),
  statusEvents: order.statusEvents.map((event) => only(event, EVENT)),
});
