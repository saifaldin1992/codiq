/**
 * Small pieces of the storefront checkout, kept out of the page so it stays readable:
 * the retry rules for a stale cart, and ق-318 — a cart that is all digital asks no address.
 */
import { MonitorDown } from "lucide-react";
import { t } from "@/i18n";
import type { Cart } from "@/lib/storefront-api";

/** A fresh idempotency key for one attempt at placing the order. */
export function newAttemptKey() {
  return crypto.randomUUID();
}

/** Refusals that mean «your cart moved on»: refresh it and retry under a new key. */
export const REFRESH_AND_RETRY: string[] = [
  "CART_VERSION_CONFLICT",
  "CART_ALREADY_CHECKED_OUT",
  "CART_PRICE_CHANGED",
  "ORDER_TOTAL_CHANGED",
  "IDEMPOTENCY_KEY_REUSED",
];

/** ق-318 — every line is a digital product: nothing travels, so the server asks no address. */
export function cartIsDigital(cart: Cart | null) {
  return Boolean(cart?.items.length && cart.items.every((item) => item.product?.digital));
}

/** What stands where the address would: why there is none to give. */
export function DigitalNoAddress({
  className = "rounded-[24px] bg-codiq-surface p-4 shadow-sm",
}: {
  className?: string;
}) {
  return (
    <section className={className} data-testid="checkout-digital-only">
      <div className="flex items-center gap-2">
        <MonitorDown className="h-5 w-5 text-codiq-accent" />
        <h2 className="font-black text-codiq-text">{t("digital.checkout.title")}</h2>
      </div>
      <p className="mt-3 text-sm leading-6 text-codiq-text-secondary">
        {t("digital.checkout.hint")}
      </p>
    </section>
  );
}
