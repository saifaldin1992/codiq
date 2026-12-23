/**
 * Ideas study ح-1 — the merchant's optional second factor, on «أمان الحساب». The
 * owner's card (two-step enrolment, browser-side QR, ten recovery codes shown
 * once, password to switch off) pointed at the merchant's routes and words.
 */
import { OwnerTotpCard } from "@/components/OwnerAccountPanels";

export function MerchantTotpCard() {
  return (
    <OwnerTotpCard
      setup={{
        id: "merchant-totp",
        status: "/api/merchant/security/totp",
        begin: "/api/merchant/security/totp/begin",
        confirm: "/api/merchant/security/totp/confirm",
        disable: "/api/merchant/security/totp/disable",
        words: "totp.merchant",
      }}
    />
  );
}
