/**
 * Ideas study م-1 — the ad landing template's two rules, read by the public product payload,
 * the storefront settings and the landing order (`modules/landing-orders`).
 */
import { HttpError } from "../../auth/auth.errors.js";

/** Does this product open as a landing page? The store's mode, and in `selected` its own mark. */
export function landingOn(mode: string, productMarked: boolean): boolean {
  return mode === "all" || (mode === "selected" && productMarked);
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
      "قالب صفحة الإعلان يحتاج الشراء كضيف — فعّله معه، أو أطفئ القالب أولاً."
    );
}
