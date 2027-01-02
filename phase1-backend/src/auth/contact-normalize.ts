import { toAsciiDigits } from "../../../shared/text/digits.js";
import { HttpError } from "./auth.errors.js";

/**
 * ق-160 — the shopper's number, in the shape a shopper actually types.
 *
 * This used to demand E.164 and refuse the local `07…` form, and it said so in
 * English: «Phone must use E.164 format.» Meanwhile the storefront's own signup
 * field carries the placeholder `07XXXXXXXXX` and sends what was typed
 * verbatim (`CustomerAuthPage.tsx`). So the form asked an Iraqi for the number
 * he writes on paper, and the server refused it — at the FIRST gate a shopper
 * ever meets, on an Arabic-first platform, in English.
 *
 * It was found by driving the commercial path against a live deployment. No
 * suite could see it: every test wrote E.164 because the function demanded it,
 * so the tests and the code agreed with each other and disagreed with the form.
 *
 * WIDENING IS STRICTLY ADDITIVE, which is what makes it safe to do here. The
 * comment on `normalizeIraqiMobile` was right to be careful — this helper backs
 * customer registration, customer sign-in AND every shipping address — but the
 * three move together and none of them loses anything:
 *
 *   · registration: `0770…` now stores the same `+9647…` E.164 it always stored;
 *   · sign-in: an input that used to be REFUSED now resolves to the row it was
 *     always going to match — nobody who could sign in before cannot now;
 *   · addresses: the stored value is unchanged in shape.
 *
 * Every input that used to succeed still normalises identically. Only the
 * refusals change, and they change to acceptance.
 */
export function normalizePhone(value: unknown): string {
  // BOTH refusals name the accepted shapes. A person reading either one is
  // looking at a field the form just rejected, and «مطلوب» alone answers «what
  // is wrong» without answering «what do I type».
  const SHAPES = "بصيغة 07XXXXXXXXX أو \u200E+9647XXXXXXXXX";
  if (typeof value !== "string")
    throw new HttpError(400, "INVALID_PHONE", `رقم الهاتف مطلوب — ${SHAPES}.`);
  const normalized = toE164(value);
  if (!normalized) throw new HttpError(400, "INVALID_PHONE", `اكتب رقم هاتفك ${SHAPES}.`);
  return normalized;
}

/**
 * The permissive core: any shape an Iraqi actually types, turned into E.164, or
 * `null` when it cannot be. It NEVER throws — the callers decide what a failure
 * means, and for one of them (public order tracking) the answer must stay a
 * generic miss rather than a distinguishable format error.
 *
 * `07…` is mapped to `+9647…` because that is the form people write on paper,
 * on shop signs and into forms; refusing it teaches nothing and loses the person.
 *
 * This was living privately inside `order-tracking.service.ts`, where a second
 * caller could not see it. Lifting it here is ق-06 applied to a function rather
 * than to a component: written once, used, never copied a third time.
 */
export function toE164(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const compact = toAsciiDigits(value.trim()).replace(/[\s().-]/g, ""); // ٠٧٧… too (ق-567)
  const withCountry = /^07[0-9]{8,9}$/.test(compact) ? `+964${compact.slice(1)}` : compact;
  const normalized = withCountry.startsWith("00") ? `+${withCountry.slice(2)}` : withCountry;
  return /^\+[1-9][0-9]{7,14}$/.test(normalized) ? normalized : null;
}

/** `+964` followed by 7 and nine digits — an Iraqi mobile and nothing else. */
export const IRAQI_MOBILE_E164 = /^\+9647[0-9]{9}$/;

/**
 * P27-12 — the merchant's own contact number, which becomes his sign-in identity
 * in P27-21 and therefore has to be exact.
 *
 * Deliberately NOT `normalizePhone`, and the reason CHANGED in ق-160 without the
 * separation losing its point. That helper used to refuse the local `07…` form;
 * it no longer does — a shopper types what the form's own placeholder asks for.
 * What it still does not do is insist the number be an Iraqi MOBILE, and that is
 * the whole distinction now: a shopper may hand over any reachable number, while
 * this one is a sign-in identity and a courier's calling channel.
 *
 * A landline is refused on purpose. This number is a cash-on-delivery channel —
 * a call before the courier arrives, a WhatsApp message about a return — and a
 * landline does not serve it. Widening the rule later is a two-line migration.
 */
export function normalizeIraqiMobile(value: unknown): string {
  const normalized = toE164(value);
  if (!normalized || !IRAQI_MOBILE_E164.test(normalized)) {
    throw new HttpError(
      422,
      "INVALID_MERCHANT_PHONE",
      "رقم الهاتف يجب أن يكون رقم موبايل عراقياً بصيغة 07XXXXXXXXX أو \u200E+9647XXXXXXXXX."
    );
  }
  return normalized;
}

/** The person behind the business name — «متجر النور» does not answer a phone. */
export function normalizeOwnerName(value: unknown): string {
  const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 120) {
    throw new HttpError(422, "INVALID_OWNER_NAME", "الاسم الشخصي يجب أن يتكون من حرفين على الأقل.");
  }
  return name;
}
