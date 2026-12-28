/** ق-505 — the checkout's order as «راجع طلبك» shows it. */
import type { Reviewed } from "@/components/storefront/order-review";
import { t } from "@/i18n";
import { displayPhone } from "@/lib/contact-links";
import { lineName } from "@/lib/line-name";
import type { OrderView } from "./sums";

/** Whom it goes to: the address he typed, or the saved one he chose. */
function recipient(order: OrderView) {
  if (order.typing) return { ...order.address, phone: order.address.phoneContact };
  const saved = order.addresses.find((entry) => entry.id === order.selectedAddressId);
  return saved && { ...saved, phone: saved.phoneContactNormalized };
}

export function reviewed(order: OrderView): Reviewed {
  const { cart, customer, goesNowhere, guestMode, knownDelivery, pickup } = order;
  const fee = goesNowhere ? 0 : (order.fee ?? 0);
  const to = goesNowhere ? undefined : recipient(order);
  const { recipientName, phoneContact } = order.draft;
  const buyer = guestMode
    ? [order.guestName, order.guestPhone]
    : pickup
      ? [recipientName, phoneContact]
      : [customer?.fullName ?? "", customer?.phoneNormalized ?? ""];
  const [name = "", phone = ""] = to ? [to.recipientName, to.phone] : buyer;
  return {
    lines: cart.items.map((item) => ({
      key: item.id,
      name: lineName(item.product?.name ?? "", item.variant?.name),
      quantity: item.quantity,
      totalIqd: item.priceSnapshotIqd * item.quantity,
    })),
    who: [name, phone && displayPhone(phone), order.secondPhone.trim()],
    address: to
      ? [knownDelivery?.governorate ?? "", to.city, to.fullAddress, to.landmark ?? ""]
      : [],
    pickup: pickup ? [t("pickup.title"), order.config?.contact?.addressLine ?? ""] : undefined,
    payment: order.method.displayName,
    discountIqd: order.subtotal + fee - order.total,
    feeIqd: goesNowhere ? null : fee,
    totalIqd: order.total,
  };
}
