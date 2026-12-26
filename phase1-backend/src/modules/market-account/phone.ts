/**
 * ق-515 — a shopper's number in the market: confirmed once, for every store in it, by a code whose
 * message Codiq pays for. While nothing sends codes (services/phone-codes/provider.ts) the earlier
 * rule stands: buying waits for the confirmed address.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import type { PhoneResult } from "../../services/phone-codes/check-row.js";
import { couldNotReach, readCode, sendCode } from "../../services/phone-codes/codes.js";
import { codeSender, type PhoneChannel } from "../../services/phone-codes/provider.js";

const asked = (phone: string) => ({
  ...{ place: { storeId: null }, purpose: "order" as const, to: phone },
  signedBy: "كودك ماركت",
});

/** The step the page shows next, as a store's own checkout answers it (modules/phone-codes). */
export async function sendShopperCode(
  shopper: { phoneNormalized: string; phoneVerifiedAt: Date | null },
  channel: PhoneChannel
): Promise<"code" | "channel" | "none"> {
  if (!codeSender() || shopper.phoneVerifiedAt) return "none";
  if (await sendCode(asked(shopper.phoneNormalized), channel)) return "code";
  return channel === "whatsapp" ? "channel" : "none";
}

export async function confirmShopperPhone(
  shopper: { id: string; phoneNormalized: string },
  code: string
) {
  await readCode(asked(shopper.phoneNormalized), code);
  await prisma.shopper.updateMany({
    where: { id: shopper.id, phoneNormalized: shopper.phoneNormalized },
    data: { phoneVerifiedAt: new Date() },
  });
}

/**
 * Buying waits for the confirmed number — or for the partner app, which proved the phone itself.
 * Without this, a stranger who typed another person's number could order in that number's name.
 */
export async function assertShopperMayBuy(shopperId: string): Promise<PhoneResult | undefined> {
  const shopper = await prisma.shopper.findUniqueOrThrow({
    where: { id: shopperId },
    select: {
      ...{ emailVerifiedAt: true, phoneVerifiedAt: true, phoneNormalized: true },
      _count: { select: { partnerLinks: true } },
    },
  });
  const byPartner = shopper._count.partnerLinks > 0;
  if (codeSender()) {
    if (shopper.phoneVerifiedAt || byPartner) return "confirmed";
    if (shopper.phoneNormalized && (await couldNotReach(asked(shopper.phoneNormalized))))
      return "unconfirmed";
    throw new HttpError(428, "PHONE_CODE_REQUIRED", "أكّد رقمك برمز يصلك، ثم يُرسل طلبك.");
  }
  if (shopper.emailVerifiedAt || shopper.phoneVerifiedAt || byPartner) return undefined;
  throw new HttpError(
    403,
    "SHOPPER_EMAIL_UNCONFIRMED",
    "أكّد بريدك الإلكترونيّ أوّلاً — افتح الرابط الذي أرسلناه إليك، أو اطلب رابطاً جديداً من صفحة حسابك."
  );
}
