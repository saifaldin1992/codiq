/**
 * ق-581 — one offer to many shoppers, a hundred at a time: counted against their week, then sent.
 * The caller marks the offer as being sent, and `renew`s the mark after every hundred. A mark
 * older than STALE_MS belongs to a server that stopped: another takes the offer up, and tells
 * only those not told yet. Counting comes first, so a server that stops in between leaves at
 * most that hundred unheard — nobody hears an offer twice.
 */
import type { PrismaClient } from "@prisma/client";
import { deliver, type PushMail, type PushTarget } from "./deliver.js";
import { claimOffers, type Offer } from "./offer-cap.js";

const SHOPPERS_AT_ONCE = 100;
/** Longer than a hundred shoppers take when every push service answers at its slowest. */
const STALE_MS = 5 * 60_000;

/** Nobody is sending it: never taken up, or its server stopped. */
export const takenBefore = (now: Date) => new Date(now.getTime() - STALE_MS);

type ShopperTarget = PushTarget & { shopperId: string | null };
type ShopperMail = PushMail & { target: ShopperTarget };

const shoppersOf = (mails: ShopperMail[], among = (_id: string) => true) =>
  new Set(
    mails.flatMap(({ target: { id, shopperId } }) => (shopperId && among(id) ? shopperId : []))
  );

/** `told`: counted against their week. `reached`: at least one of his phones took it. */
export async function sendOffer(
  db: PrismaClient,
  offer: Offer,
  mails: ShopperMail[],
  renew: (reached: number) => Promise<unknown>
) {
  const shopperIds = Array.from(shoppersOf(mails));
  let told = 0;
  for (let from = 0; from < shopperIds.length; from += SHOPPERS_AT_ONCE) {
    const claimed = await claimOffers(db, shopperIds.slice(from, from + SHOPPERS_AT_ONCE), offer);
    const now = mails.filter(({ target }) => target.shopperId && claimed.has(target.shopperId));
    const { sent } = await deliver(db, now);
    told += claimed.size;
    await renew(shoppersOf(now, (id) => sent.has(id)).size);
  }
  return told;
}
