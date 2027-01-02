/**
 * ق-526 — what a merchant asks of an order: the least its goods come to, and two boxes that stay
 * off his checkout until he switches them on — a second phone number, and a note.
 */
import type { Prisma } from "@prisma/client";
import { leftToMinimum } from "../../../../shared/storefront/minimum-order.js";
import { HttpError } from "../../auth/auth.errors.js";
import { toE164 } from "../../auth/identity.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { LOCALE } from "../../../../shared/text/locale.js";

export const TERMS_SELECT = {
  minOrderIqd: true,
  askSecondPhone: true,
  askOrderNote: true,
} as const;
type TermsRow = Prisma.StoreGetPayload<{ select: typeof TERMS_SELECT }>;

/** As the store's public settings say it: a box that is off is not there. */
export const publicTerms = (row: TermsRow) => ({
  ...(row.minOrderIqd ? { minOrderIqd: row.minOrderIqd } : {}),
  ...(row.askSecondPhone ? { asksSecondPhone: true } : {}),
  ...(row.askOrderNote ? { asksNote: true } : {}),
});

const amount = (iqd: number) => `${iqd.toLocaleString(LOCALE)} د.ع`;

const minimumLine = (minimumIqd: number, leftIqd: number) =>
  `أقل مبلغ للطلب من هذا المتجر ${amount(minimumIqd)}. بقي ${amount(leftIqd)}.`;

export function assertMinimum(goodsIqd: number, minimumIqd: number | null | undefined) {
  const leftIqd = leftToMinimum(goodsIqd, minimumIqd);
  if (!minimumIqd || !leftIqd) return;
  const said = minimumLine(minimumIqd, leftIqd);
  throw new HttpError(422, "ORDER_BELOW_MINIMUM", said, { minimumIqd, leftIqd });
}

const BAD_SECOND = "الرقم الثاني غير صحيح. صحّحه بصيغة 07XXXXXXXXX أو اتركه فارغاً.";

/** The second number he left, as numbers are kept; null when it is empty or his first again. */
export function secondPhoneOf(typed: unknown, first: string | null) {
  if (typeof typed !== "string" || !typed.trim()) return null;
  const second = toE164(typed);
  if (!second) throw new HttpError(422, "INVALID_SECOND_PHONE", BAD_SECOND);
  return second === first ? null : second;
}

export async function orderTerms(storeId: string) {
  const db = await dbForStore(storeId);
  return db.store.findUniqueOrThrow({ where: { id: storeId }, select: TERMS_SELECT });
}

export async function saveOrderTerms(storeId: string, data: TermsRow) {
  const db = await dbForStoreWrite(storeId);
  return db.store.update({ where: { id: storeId }, data, select: TERMS_SELECT });
}
