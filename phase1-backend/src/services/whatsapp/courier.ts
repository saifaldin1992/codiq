/**
 * ق-552 — an order's facts for whoever carries it, sent by the store from its own WhatsApp: the
 * order, the store, who receives it and where, and the money to take. It goes to the number the
 * store wrote beside the courier's name; without one the sender picks whom.
 */
import { governorateLabel } from "../../../../shared/geo/governorates.js";
import { toE164 } from "../../auth/contact-normalize.js";
import { dbForStore } from "../../db/tenant-router.js";
import { cashToCollectIqd } from "../delivery/fields.js";
import { NUMBER_FIELDS, numberState } from "../phone-codes/number-owner.js";
import { OPEN_STATUSES } from "../preorder-bookings.js";
import { whatsappLink } from "./ready.js";
import { LOCALE } from "../../../../shared/text/locale.js";

/** The log holds no longer message (order_whatsapp_sends_body_ck). */
const LONGEST = 2000;
const money = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
/** A number stays as it is dialled inside an Arabic line. */
const dialled = (phone: string) => `\u200E${phone}`;

const PARCEL = {
  orderNumber: true,
  customerName: true,
  secondPhone: true,
  shippingGovernorate: true,
  shippingAddressLine1: true,
  shippingAddressLine2: true,
  shippingLandmark: true,
  totalIqd: true,
  deliveryFeeIqd: true,
  receivedIqd: true,
  paymentStatus: true,
  paymentMethodCode: true,
  courierName: true,
  ...NUMBER_FIELDS,
} as const;

async function courierNumber(storeId: string, name: string) {
  const db = await dbForStore(storeId);
  const listed = await db.storeCourier.findFirst({
    where: { storeId, name: { equals: name, mode: "insensitive" } },
    select: { phone: true },
  });
  return toE164(listed?.phone);
}

/**
 * Null when nobody carries it: a pick-up, an order that is over, one without an address, or one the
 * number's owner said is not his.
 */
export async function courierParcel(store: { id: string; name: string }, orderId: string) {
  const db = await dbForStore(store.id);
  const order = await db.storeOrder.findFirst({
    where: {
      ...{ id: orderId, storeId: store.id, fulfilment: "delivery" },
      status: { in: OPEN_STATUSES },
      OR: [{ shippingLandmark: { not: null } }, { shippingAddressLine1: { not: null } }],
    },
    select: PARCEL,
  });
  if (!order || numberState(order.phoneCheck) === "disputed") return null;
  const owed = cashToCollectIqd(order);
  const phones = [order.recipientPhone, order.secondPhone].flatMap((one) => (one ? [one] : []));
  const address = [
    order.shippingGovernorate && governorateLabel(order.shippingGovernorate),
    order.shippingAddressLine1,
    order.shippingAddressLine2,
  ];
  const lines = [
    `طلب رقم ${order.orderNumber} من ${store.name}`,
    owed > 0 ? `المبلغ من الزبون: ${money.format(owed)} د.ع` : "المبلغ مدفوع، لا تأخذ شيئاً.",
    `الزبون: ${order.customerName}`,
    phones.length && `الهاتف: ${phones.map(dialled).join(" أو ")}`,
    `العنوان: ${address.filter(Boolean).join("، ")}`,
    order.shippingLandmark && `أقرب نقطة دالة: ${order.shippingLandmark}`,
  ];
  const body = lines.filter(Boolean).join("\n").slice(0, LONGEST);
  const name = order.courierName?.trim() || null;
  const phone = name && (await courierNumber(store.id, name));
  return { name, phone, body, waUrl: whatsappLink(phone, body) };
}
