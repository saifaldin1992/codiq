/**
 * ق-562 — somebody of the store signed in: its ninety days begin again, and a store that went out
 * of sight is back before the page after the sign-in is chosen.
 *
 * Its merchant and his own team are people of every store of his; an employee, of the store whose
 * door he came through.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";

const BACK = { idleHidesOn: null, idleHiddenAt: null };

const entered = (where: Prisma.StoreWhereInput) =>
  prisma.store.updateMany({ where, data: { ...BACK, lastEnteredAt: new Date() } });

export const merchantEntered = (merchantId: string) => entered({ merchantId });

export function staffEntered(staffId: string, storeSlug: string) {
  const seat = { some: { staffId, isActive: true, deletedAt: null } };
  return entered({
    OR: [
      { slug: storeSlug, staffMemberships: seat },
      { merchant: { stores: { some: { slug: storeSlug } }, teamMemberships: seat } },
    ],
  });
}

/** A move to another plan: nothing said of the old one holds. In the caller's transaction. */
export const backWithPlan = (tx: Prisma.TransactionClient, merchantId: string) =>
  tx.store.updateMany({ where: { merchantId }, data: BACK });
