/** ق-505 — the checkout's order as «راجع طلبك» shows it. */
import type { Reviewed } from "@/components/storefront/order-review";
import { displayPhone } from "@/lib/contact-links";
import type { OrderView } from "./sums";

/** Whom it goes to: the address he typed, or the saved one he chose. */
function recipient(order: OrderView) {
  if (order.typing) return { ...order.address, phone: order.address.phoneContact };
  const saved = order.addresses.find((entry) => entry.id === order.selectedAddressId);
  return saved && { ...saved, phone: saved.phoneContactNormalized };
}

export function reviewed(order: OrderView): Reviewed {
  const { cart, customer, digitalOnly, guestMode, knownDelivery } = order;
  const fee = digitalOnly ? 0 : (order.fee ?? 0);
  const to = digitalOnly ? undefined : recipient(order);
  const buyer = guestMode
    ? [order.guestName, order.guestPhone]
    : [customer?.fullName ?? "", customer?.phoneNormalized ?? ""];
  const [name = "", phone = ""] = to ? [to.recipientName, to.phone] : buyer;
  return {
    lines: cart.items.map((item) => ({
      key: item.id,
      name: item.product?.name ?? "",
      quantity: item.quantity,
      totalIqd: item.priceSnapshotIqd * item.quantity,
    })),
    who: [name, phone && displayPhone(phone)],
    address: to
      ? [knownDelivery?.governorate ?? "", to.city, to.fullAddress, to.landmark ?? ""]
      : [],
    payment: order.method.displayName,
    discountIqd: order.subtotal + fee - order.total,
    feeIqd: digitalOnly ? null : fee,
    totalIqd: order.total,
  };
}
