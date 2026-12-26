/**
 * ق-203 — what the checkout page holds: the addresses and the fee to the chosen one, the coupon,
 * the guest's name and number, the payment method, and the key that makes a repeated press one
 * order. What the numbers add up to is `sums.ts`; sending the order is `place-order.ts`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { type AddressDraft, emptyAddress } from "@/components/AddressForm";
import * as extras from "@/components/storefront/checkout-extras";
import { useCartBundleSaving } from "@/components/storefront/bundles/cart-saving";
import { useDeliveryAreas } from "@/components/storefront/use-delivery-areas";
import { useServerTotal } from "@/components/storefront/use-server-total";
import { useStorefront } from "@/components/StorefrontProvider";
import {
  type Address,
  type CouponPreview,
  type DeliveryQuote,
  errorMessage,
  type PublicPaymentMethod,
  type RefusedCartLine,
  storefrontApi,
} from "@/lib/storefront-api";

const { newAttemptKey } = extras;
type Store = ReturnType<typeof useStorefront>;

const CASH: PublicPaymentMethod = { code: "cod", displayName: "الدفع عند الاستلام", kind: "cod" };

/** The delivery fee to one saved address; asked again whenever the address changes. */
function useDeliveryQuote(slug: string, selectedAddressId: string | null, wanted: boolean) {
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [delivery, setDelivery] = useState<DeliveryQuote | null>(null);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const loadDelivery = useCallback(
    async (addressId: string | null) => {
      if (!addressId || !wanted) {
        setDelivery(null);
        setDeliveryError(null);
        return;
      }
      setLoadingQuote(true);
      try {
        const result = await storefrontApi.deliveryQuote(slug, addressId);
        setDelivery(result.delivery);
        setDeliveryError(null);
      } catch (error) {
        setDelivery(null);
        setDeliveryError(errorMessage(error));
      } finally {
        setLoadingQuote(false);
      }
    },
    [slug, wanted]
  );

  useEffect(() => {
    void loadDelivery(selectedAddressId);
  }, [loadDelivery, selectedAddressId]);
  return { delivery, deliveryError, loadingQuote, loadDelivery };
}

/** The shopper's saved addresses, and the fee to the one chosen. */
function useAddresses({ slug, customer }: Store, setPageError: (message: string | null) => void) {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [loadingAddresses, setLoadingAddresses] = useState(true);

  // ق-464: with no address on file the form is open at once — nothing to press first.
  const loadAddresses = useCallback(async () => {
    if (!customer) {
      setLoadingAddresses(false);
      return;
    }
    setLoadingAddresses(true);
    try {
      const result = await storefrontApi.addresses(slug);
      setAddresses(result.addresses);
      if (!result.addresses.length) setShowAddressForm(true);
      setSelectedAddressId((current) =>
        current && result.addresses.some((address) => address.id === current)
          ? current
          : (result.addresses.find((address) => address.isDefault)?.id ??
            result.addresses[0]?.id ??
            null)
      );
      setPageError(null);
    } catch (error) {
      setPageError(errorMessage(error));
    } finally {
      setLoadingAddresses(false);
    }
  }, [customer, slug, setPageError]);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);
  const quote = useDeliveryQuote(slug, selectedAddressId, Boolean(customer) && !showAddressForm);

  const chosen = { selectedAddressId, setSelectedAddressId, showAddressForm, setShowAddressForm };
  return { addresses, setAddresses, loadingAddresses, loadAddresses, ...chosen, ...quote };
}

/**
 * Phase 20B-1: the preview is advisory; a coupon the checkout rejects clears the applied state.
 * ق-464: a cart that changed asks for its discount again, so the total is never an old one.
 */
function useCoupon(slug: string, cartVersion: number | undefined, renewKey: () => void) {
  const [couponDraft, setCouponDraft] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponPreview | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const code = appliedCoupon?.code;

  const priceCoupon = useCallback(
    async (wanted: string) => {
      setApplyingCoupon(true);
      setCouponError(null);
      try {
        setAppliedCoupon((await storefrontApi.couponPreview(slug, wanted)).preview);
      } catch (error) {
        setAppliedCoupon(null);
        setCouponError(errorMessage(error));
      } finally {
        setApplyingCoupon(false);
      }
    },
    [slug]
  );
  const recheckCoupon = useCallback(() => {
    if (code) void priceCoupon(code);
  }, [code, priceCoupon]);
  const pricedAt = useRef(cartVersion);
  useEffect(() => {
    if (pricedAt.current === cartVersion) return;
    pricedAt.current = cartVersion;
    recheckCoupon();
  }, [cartVersion, recheckCoupon]);

  async function applyCoupon() {
    if (!couponDraft.trim() || applyingCoupon) return;
    await priceCoupon(couponDraft.trim());
    renewKey();
  }

  function clearCoupon() {
    setAppliedCoupon(null);
    setCouponDraft("");
    setCouponError(null);
    renewKey();
  }

  const applied = { appliedCoupon, setAppliedCoupon, couponError, setCouponError };
  const asking = { couponDraft, setCouponDraft, applyingCoupon, applyCoupon, clearCoupon };
  return { ...asking, recheckCoupon, ...applied };
}

/**
 * Who is buying and the address he types. A guest is his own recipient until he says otherwise
 * (ق-465), so his name is asked once; a signed-in shopper's new address starts from his account.
 */
function useBuyer(customer: Store["customer"]) {
  const [draft, setDraft] = useState<AddressDraft>(emptyAddress);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [otherRecipient, setOtherRecipient] = useState(false);
  const [secondPhone, setSecondPhone] = useState(""); // ق-526
  const name = customer?.fullName ?? "";
  const phone = customer?.phoneNormalized ?? "";
  useEffect(() => {
    setDraft((typed) => ({
      ...typed,
      recipientName: typed.recipientName || name,
      phoneContact: typed.phoneContact || phone,
    }));
  }, [name, phone]);
  const typed = { guestName, setGuestName, guestPhone, setGuestPhone, guestEmail, setGuestEmail };
  const second = { secondPhone, setSecondPhone };
  return { draft, setDraft, otherRecipient, setOtherRecipient, ...second, ...typed };
}

/** ق-209: which of the merchant's switched-on methods he picked. */
function useMethod(config: Store["config"]) {
  const offered = config?.paymentMethods;
  const methods = useMemo(() => (offered?.length ? offered : [CASH]), [offered]);
  const [paymentMethodCode, setPaymentMethodCode] = useState<string>("cod");
  useEffect(() => {
    if (!methods.some((method) => method.code === paymentMethodCode))
      setPaymentMethodCode(methods[0]!.code);
  }, [methods, paymentMethodCode]);
  const method = methods.find((entry) => entry.code === paymentMethodCode) ?? methods[0]!;
  return { methods, method, paymentMethodCode, setPaymentMethodCode };
}

export function useCheckout() {
  const store = useStorefront();
  const { slug, cart, customer, config } = store;
  const [, navigate] = useLocation();
  const [pageError, setPageError] = useState<string | null>(null);
  const [refused, setRefused] = useState<RefusedCartLine[]>([]);
  // ق-464: the refusal is about the price — news to read, not something that went wrong.
  const [priceMoved, setPriceMoved] = useState(false);
  const [savingReads, setSavingReads] = useState(0);
  const [accountExists, setAccountExists] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => newAttemptKey());
  // CD-5: 0 unless he redeems; the key is then omitted, so the fingerprint stays as it was.
  const [loyaltyPoints, setLoyaltyPoints] = useState(0);
  const [loyaltyDiscountIqd, setLoyaltyDiscountIqd] = useState(0);
  // PG-5 (ق-73): «اتصل قبل الوصول» · «هدية». Sent only when written.
  const [note, setNote] = useState("");
  const [wantsPickup, setPickup] = useState(false); // ق-525
  const guestMode = !customer && Boolean(config?.guestCheckout);
  const asked = {
    bundleSaving: useCartBundleSaving(slug, cart, savingReads), // م-4: before the coupon
    readSavingAgain: () => setSavingReads((times) => times + 1),
    // ق-162: the governorates this store delivers to, loaded once and publicly BEFORE he types:
    // a field that makes him guess a value the server matches exactly refuses him at the end.
    ...useDeliveryAreas(slug),
    ...useAddresses(store, setPageError),
    ...useCoupon(slug, cart?.version, () => setIdempotencyKey(newAttemptKey())),
    ...useBuyer(customer),
    ...useServerTotal(),
    ...useMethod(config),
  };
  const points = { loyaltyPoints, setLoyaltyPoints, loyaltyDiscountIqd, setLoyaltyDiscountIqd };
  const said = { pageError, setPageError, refused, setRefused, priceMoved, setPriceMoved };
  const attempt = { submitting, setSubmitting, idempotencyKey, setIdempotencyKey, note, setNote };
  const collects = { wantsPickup, setPickup };
  const [codeAsked, setCodeAsked] = useState(false); // ق-515: his number waits for a code
  const door = { accountExists, setAccountExists, codeAsked, setCodeAsked };
  return {
    ...store,
    ...collects,
    navigate,
    guestMode,
    ...asked,
    ...points,
    ...said,
    ...door,
    ...attempt,
  };
}
export type Checkout = ReturnType<typeof useCheckout>;
