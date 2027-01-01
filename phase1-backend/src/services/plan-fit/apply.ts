/**
 * ق-559 — putting away what a plan has no room for, and giving it back when a plan has.
 *
 * Nothing is deleted and nothing is lost: what each thing was is written beside it, and it comes
 * back as it was. Put away, a product is off and a category is hidden, so every list, basket, till
 * and search that asks whether they are on already knows; a store is not active (the
 * `stores_status_sync` trigger), and an employee's seat is off and his sessions end.
 */
import { Prisma } from "@prisma/client";
import type { Room } from "./room.js";
import { NOTHING_CHOSEN, whatStays, type Choice, type Stays } from "./stays.js";

type Tx = Prisma.TransactionClient;

/** For the passes that put away a whole merchant's things in one transaction. */
export const ENOUGH_FOR_ALL_HE_HAS = { timeout: 30_000, maxWait: 10_000 };

const hisStores = (merchantId: string) =>
  Prisma.sql`(SELECT id FROM stores WHERE merchant_id = ${merchantId}::uuid)`;

async function putAway(tx: Tx, merchantId: string, stays: Stays, now: Date) {
  const his = hisStores(merchantId);
  await tx.$executeRaw`
    UPDATE products SET plan_hidden_at = ${now}, plan_hidden_was_active = is_active,
           is_active = false, updated_at = ${now}
     WHERE store_id IN ${his} AND plan_hidden_at IS NULL AND deleted_at IS NULL
       AND id NOT IN (${stays.products})`;
  await tx.$executeRaw`
    UPDATE product_categories SET plan_hidden_at = ${now}, plan_hidden_was_hidden = hidden,
           hidden = true, updated_at = ${now}
     WHERE store_id IN ${his} AND plan_hidden_at IS NULL AND deleted_at IS NULL
       AND id <> ALL(${stays.categories}::uuid[])`;
  await tx.store.updateMany({
    where: { merchantId, planHiddenAt: null, id: { notIn: stays.stores } },
    data: { planHiddenAt: now },
  });
  const seat = { isActive: true, deletedAt: null, id: { notIn: stays.seats } };
  await tx.staffSession.updateMany({
    where: {
      revokedAt: null,
      OR: [
        { membership: { ...seat, store: { merchantId } } },
        { merchantMembership: { ...seat, merchantId } },
      ],
    },
    data: { revokedAt: now },
  });
  await tx.storeStaffMembership.updateMany({
    where: { ...seat, store: { merchantId } },
    data: { isActive: false, planHiddenAt: now, permissionVersion: { increment: 1 } },
  });
  await tx.merchantMembership.updateMany({
    where: { ...seat, merchantId },
    data: { isActive: false, planHiddenAt: now },
  });
}

async function giveBack(tx: Tx, merchantId: string, stays: Stays, now: Date) {
  const his = hisStores(merchantId);
  await tx.store.updateMany({
    where: { merchantId, planHiddenAt: { not: null }, id: { in: stays.stores } },
    data: { planHiddenAt: null },
  });
  await tx.$executeRaw`
    UPDATE product_categories SET hidden = plan_hidden_was_hidden, plan_hidden_at = NULL,
           plan_hidden_was_hidden = NULL, updated_at = ${now}
     WHERE store_id IN ${his} AND plan_hidden_at IS NOT NULL
       AND id = ANY(${stays.categories}::uuid[])`;
  await tx.$executeRaw`
    UPDATE products SET is_active = plan_hidden_was_active, plan_hidden_at = NULL,
           plan_hidden_was_active = NULL, updated_at = ${now}
     WHERE store_id IN ${his} AND plan_hidden_at IS NOT NULL AND deleted_at IS NULL
       AND id IN (${stays.products})`;
  const seat = { planHiddenAt: { not: null }, deletedAt: null, id: { in: stays.seats } };
  await tx.storeStaffMembership.updateMany({
    where: { ...seat, store: { merchantId } },
    data: { isActive: true, planHiddenAt: null, permissionVersion: { increment: 1 } },
  });
  await tx.merchantMembership.updateMany({
    where: { ...seat, merchantId },
    data: { isActive: true, planHiddenAt: null },
  });
}

/** In the caller's transaction, behind any other count of this merchant (usage.ts). */
const oneAtATime = (tx: Tx, merchantId: string) =>
  tx.$queryRaw`SELECT id FROM merchants WHERE id = ${merchantId}::uuid FOR UPDATE`;

/** Gives back what the plan has room for, and takes nothing away. */
export async function giveBackWhatFits(tx: Tx, merchantId: string, room: Room, now: Date) {
  await oneAtATime(tx, merchantId);
  await giveBack(tx, merchantId, await whatStays(tx, merchantId, room, NOTHING_CHOSEN), now);
}

/** Leaves exactly what stays: the rest is put away, and what stays is given back if it was. */
export async function fitToRoom(
  tx: Tx,
  merchantId: string,
  { room, chosen, now }: { room: Room; chosen: Choice; now: Date }
) {
  await oneAtATime(tx, merchantId);
  // Read once, before either write: what is put away first would be read as put away after.
  const stays = await whatStays(tx, merchantId, room, chosen);
  const products = await tx.$queryRaw<{ id: string }[]>(stays.products);
  const ids = products.map((row) => row.id);
  const settled = { ...stays, products: Prisma.sql`SELECT unnest(${ids}::uuid[])` };
  await putAway(tx, merchantId, settled, now);
  await giveBack(tx, merchantId, settled, now);
}
