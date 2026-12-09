import { prisma } from "../db/prisma.js";
import { HttpError } from "./auth.errors.js";

/**
 * ق-218 — a password somebody else chose opens nothing but the door that
 * replaces it.
 *
 * `createManualMerchant` lets a platform actor type the account's first
 * password. Nothing ever made it temporary: the merchant received it over
 * WhatsApp and had no reason to change a credential nobody told him was
 * provisional, so the person who typed it kept a working key to a live merchant
 * account — every shopper's name, phone and address, the order export, the COD
 * settlement details — with the store's own audit log attributing all of it to
 * the merchant. Platform staff hold no permission code that opens a merchant
 * dashboard, so this was the one path that granted it. And B-09 makes it the
 * LAUNCH path: the first ten merchants are recruited by hand.
 *
 * The refusal is 403 with a named code so the screen can say what to do, and
 * `POST /auth/password` is deliberately outside every guard that calls this: he
 * must always be able to reach the one action that clears it.
 *
 * It lives here rather than in `http/shared.ts` because this file is where the
 * guard that almost every store route uses already reads the merchant's live
 * state — the second argument is that same read, so the common path costs no
 * extra query.
 */
export async function assertMerchantOwnsHisPassword(
  merchantId: string,
  provisionedAt?: Date | null
) {
  const flagged =
    provisionedAt !== undefined
      ? provisionedAt
      : ((
          await prisma.merchant.findUnique({
            where: { id: merchantId },
            select: { passwordSetByProvisionerAt: true },
          })
        )?.passwordSetByProvisionerAt ?? null);
  if (flagged) {
    throw new HttpError(
      403,
      "PASSWORD_CHANGE_REQUIRED",
      "كلمة المرور الحالية اختارها من أنشأ حسابك. غيّرها من «الأمان» لتتابع — بعدها لا يعرفها غيرك."
    );
  }
}
