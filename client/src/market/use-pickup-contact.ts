/**
 * ق-525 — who comes for a market order: his account's name and number, until he types others. An
 * account opened without a name takes the one on his address.
 */
import { useState } from "react";
import type { Contact } from "@/components/storefront/pickup";
import type { CheckoutAddress } from "./market-types";
import { displayPhone, type useShopper } from "./market-shopper";

type Addresses = CheckoutAddress[] | null;
type Shopper = ReturnType<typeof useShopper>["shopper"];

export function usePickupContact(shopper: Shopper, addresses: Addresses, addressId: string | null) {
  const address = addresses?.find((row) => row.id === addressId);
  const [typed, setTyped] = useState<Contact | null>(null);
  const his = {
    recipientName: shopper?.fullName || address?.recipientName || "",
    phoneContact: shopper ? displayPhone(shopper.phone) : "",
  };
  return [typed ?? his, setTyped] as const;
}

export const whole = ({ recipientName, phoneContact }: Contact) =>
  Boolean(recipientName.trim() && phoneContact.trim());
