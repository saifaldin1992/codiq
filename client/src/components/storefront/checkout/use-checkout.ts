/**
 * ق-203 — what the checkout page holds: the addresses and the fee to the chosen one, the coupon,
 * the guest's name and number, the payment method, and the key that makes a repeated press one
 * order. What the numbers add up to is `sums.ts`; sending the order is `place-order.ts`.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { type AddressDraft, emptyAddress } from "@/components/AddressForm";
import * as extras from "@/components/storefront/checkout-extras";
import { useCartBundleSaving } from "@/components/storefront/bundles/cart-saving";
import { useDeliveryAreas } from "@/components/storefront/use-delivery-areas";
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

  const loadAddresses = useCallback(async () => {
    if (!customer) {
      setLoadingAddresses(false);
      return;
    }
    setLoadingAddresses(true);
    try {
      const result = await storefrontApi.addresses(slug);
      setAddresses(result.addresses);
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

/** Phase 20B-1: the preview is advisory; a coupon the checkout rejects clears the applied state. */
function useCoupon(slug: string, renewKey: () => void) {
  const [couponDraft, setCouponDraft] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponPreview | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  async function applyCoupon() {
    if (!couponDraft.trim() || applyingCoupon) return;
    setApplyingCoupon(true);
    setCouponError(null);
    try {
      const result = await storefrontApi.couponPreview(slug, couponDraft.trim());
      setAppliedCoupon(result.preview);
      renewKey();
    } catch (error) {
      setAppliedCoupon(null);
      setCouponError(errorMessage(error));
    } finally {
      setApplyingCoupon(false);
    }
  }

  function clearCoupon() {
    setAppliedCoupon(null);
    setCouponDraft("");
    setCouponError(null);
    renewKey();
  }

  const applied = { appliedCoupon, setAppliedCoupon, couponError, setCouponError };
  return { couponDraft, setCouponDraft, applyingCoupon, applyCoupon, clearCoupon, ...applied };
}

/** ق-201: who is buying, when nobody is signed in, and the address he types. */
function useGuest(guestMode: boolean) {
  const [draft, setDraft] = useState<AddressDraft>(emptyAddress);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  // A guest's recipient phone is his own phone until he says otherwise.
  useEffect(() => {
    if (guestMode && !draft.phoneContact && guestPhone)
      setDraft((current) => ({ ...current, phoneContact: guestPhone }));
  }, [guestMode, guestPhone, draft.phoneContact]);
  useEffect(() => {
    if (guestMode && !draft.recipientName && guestName)
      setDraft((current) => ({ ...current, recipientName: guestName }));
  }, [guestMode, guestName, draft.recipientName]);
  const typed = { guestName, setGuestName, guestPhone, setGuestPhone, guestEmail, setGuestEmail };
  return { draft, setDraft, ...typed };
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
  const [accountExists, setAccountExists] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => newAttemptKey());
  // CD-5: 0 unless he redeems; the key is then omitted, so the fingerprint stays as it was.
  const [loyaltyPoints, setLoyaltyPoints] = useState(0);
  const [loyaltyDiscountIqd, setLoyaltyDiscountIqd] = useState(0);
  // PG-5 (ق-73): «اتصل قبل الوصول» · «هدية». Sent only when written.
  const [note, setNote] = useState("");
  const guestMode = !customer && Boolean(config?.guestCheckout);
  const asked = {
    bundleSaving: useCartBundleSaving(slug, cart), // م-4: off the total, before the coupon
    // ق-162: the governorates this store delivers to, loaded once and publicly BEFORE he types:
    // a field that makes him guess a value the server matches exactly refuses him at the end.
    ...useDeliveryAreas(slug),
    ...useAddresses(store, setPageError),
    ...useCoupon(slug, () => setIdempotencyKey(newAttemptKey())),
    ...useGuest(guestMode),
    ...useMethod(config),
  };
  const points = { loyaltyPoints, setLoyaltyPoints, loyaltyDiscountIqd, setLoyaltyDiscountIqd };
  const said = { pageError, setPageError, refused, setRefused, accountExists, setAccountExists };
  const attempt = { submitting, setSubmitting, idempotencyKey, setIdempotencyKey, note, setNote };
  return { ...store, navigate, guestMode, ...asked, ...points, ...said, ...attempt };
}
export type Checkout = ReturnType<typeof useCheckout>;
