/**
 * ق-567 — a number typed ١٢٣ or ۱۲۳ is the number 123 wherever the server reads what a person
 * typed: a phone to sign in or be called on, a phone or an order looked for, a coupon, a code from
 * an app or a message, and a cell of the products file.
 *
 * Run: pnpm typed:digits
 */
import assert from "node:assert/strict";

const { toAsciiDigits } = await import("../../shared/text/digits.ts");
const { toE164, normalizeIraqiMobile } = await import("../src/auth/contact-normalize.ts");
const { phoneNeedle } = await import("../src/services/merchant-search.service.ts");
const { asOrderNumber } = await import("../src/services/order-tracking.service.ts");
const { normalizeCouponCode } = await import("../src/services/coupon.service.ts");
const { typedCode } = await import("../src/http/schemas/typed-code.ts");
const { base32Decode, currentStep, totpForCounter, verifyTotp } =
  await import("../src/auth/totp.ts");

assert.equal(toAsciiDigits("٠١٢٣٤٥٦٧٨٩ ۰۱۲۳۴۵۶۷۸۹ طلب"), "0123456789 0123456789 طلب");
for (const typed of ["٠٧٧٠١٢٣٤٥٦٧", "۰۷۷۰ ۱۲۳ ۴۵۶۷", "+٩٦٤٧٧٠١٢٣٤٥٦٧"]) {
  assert.equal(toE164(typed), "+9647701234567", typed);
  assert.equal(normalizeIraqiMobile(typed), "+9647701234567", typed);
}
assert.equal(phoneNeedle("٠٧٧٠١٢٣٤٥٦٧"), phoneNeedle("07701234567"));
assert.ok(phoneNeedle("٤٥٦٧"), "its last four digits");
assert.equal(asOrderNumber("#١٠٢٤"), "1024");
assert.equal(normalizeCouponCode(" eid٢٥ "), "EID25");
assert.equal(typedCode.parse("١٢٣ ٤٥٦"), "123456");

const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
const now = new Date();
const code = totpForCounter(base32Decode(SECRET), currentStep(now));
const typed = code.replace(/\d/g, (digit) => "٠١٢٣٤٥٦٧٨٩"[digit]);
assert.equal(verifyTotp(SECRET, typed, { now }).ok, true, "the app's code");

console.log(JSON.stringify({ suite: "typed-digits", status: "passed" }));
