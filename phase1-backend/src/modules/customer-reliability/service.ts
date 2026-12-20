/**
 * ق-365 — a phone the merchant TYPED into «موثوقيّة الزبون»: counted against the store's day and
 * written down before the record is read. The record itself is computed in
 * services/orders/customer-reliability.ts.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStoreWrite } from "../../db/tenant-router.js";
import { baghdadDay, baghdadDayBounds } from "../../services/store-traffic.service.js";
import { DAILY_LOOKUPS, reliabilityOf } from "../../services/orders/customer-reliability.js";

type Lookup = {
  storeId: string;
  actor: { kind: string; id: string | null };
  phone: string;
  source: "lookup" | "manual_order";
};

/**
 * A phone the merchant TYPED: counted against the store's daily allowance and written down, in
 * the same transaction, before the record is read. The allowance stops a store from walking the
 * phone book; the log answers «who looked this number up».
 */
export async function lookUp({ storeId, actor, phone, source }: Lookup) {
  const { from } = baghdadDayBounds(baghdadDay());
  const db = await dbForStoreWrite(storeId);
  await db.$transaction(async (tx) => {
    // One store's lookups are serialised, so two tabs cannot both take the last one.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reliability:${storeId}`}))`;
    const today = await tx.customerReliabilityLookup.count({
      where: { storeId, createdAt: { gte: from } },
    });
    if (today >= DAILY_LOOKUPS)
      throw new HttpError(
        429,
        "RELIABILITY_DAILY_LIMIT",
        `بلغتَ حدّ الاستعلام اليوميّ (${DAILY_LOOKUPS} رقم). يتجدّد الحدّ غداً بتوقيت بغداد.`
      );
    await tx.customerReliabilityLookup.create({
      data: { storeId, actorKind: actor.kind, actorId: actor.id, phoneNormalized: phone, source },
    });
  });
  const record = await reliabilityOf(phone);
  const used = await db.customerReliabilityLookup.count({
    where: { storeId, createdAt: { gte: from } },
  });
  return { record, remainingToday: Math.max(0, DAILY_LOOKUPS - used) };
}
