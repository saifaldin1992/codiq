/**
 * Ideas study م-1 — the ad landing template's two rules, read by the public product payload,
 * the storefront settings and the landing order (`modules/landing-orders`).
 */
import { HttpError } from "../../auth/auth.errors.js";

type LandingFacts = { landingEnabled: boolean; digitalKind: string | null };

/**
 * Does this product's page carry the order form? The store's mode, and in `selected` its own
 * mark. Never a digital product (ق-318): the form asks where to deliver, and it goes nowhere.
 */
export function landingOn(mode: string, product: LandingFacts): boolean {
  if (product.digitalKind !== null) return false;
  return mode === "all" || (mode === "selected" && product.landingEnabled);
}

type LandingSwitches = { productLandingMode?: string; guestCheckoutEnabled?: boolean };

/**
 * The template stands on guest checkout: a shopper an ad brings has no account. The CHECK
 * `stores_product_landing_needs_guest_checkout` holds the same rule; this names the field.
 */
export function assertLandingHasGuestCheckout(
  input: LandingSwitches,
  current: Required<LandingSwitches>
) {
  const landing = input.productLandingMode ?? current.productLandingMode;
  if (landing !== "off" && !(input.guestCheckoutEnabled ?? current.guestCheckoutEnabled))
    throw new HttpError(
      422,
      "LANDING_NEEDS_GUEST_CHECKOUT",
      "نموذج الطلب في صفحة المنتج يحتاج الشراء كضيف — فعّله معه، أو أوقف النموذج أولاً."
    );
}
