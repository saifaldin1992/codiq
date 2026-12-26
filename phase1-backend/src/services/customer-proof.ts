/**
 * ق-519 — whose is a store's customer row? A number and an address are typed by anyone; a code
 * read back is held only by their owner. The first proof decides.
 *
 *   · Whoever proves the number of a row nobody had proven gets the row, and nothing that was put
 *     on it before him opens it any more: not a password, not a session, not an address.
 *   · An address opens a row only when it was confirmed by a code, or typed by whoever proved the
 *     number, or while the number itself was never proven.
 */
import type { Prisma } from "@prisma/client";
import { dbForStoreWrite } from "../db/tenant-router.js";
import { accountTakenBack } from "./account-taken-back.js";
import { invalidateLiveResetTokens } from "./password-reset/tokens.js";
import { revokeAllSessionsWithin } from "./session.service.js";

interface Proven {
  phoneVerifiedAt: Date | null;
  emailVerifiedAt: Date | null;
  createdAt: Date;
}
export const PROVEN = { phoneVerifiedAt: true, emailVerifiedAt: true, createdAt: true } as const;

/** Does the address on this row open it, by a code or a link sent there? */
export const emailOpens = ({ phoneVerifiedAt, emailVerifiedAt, createdAt }: Proven) =>
  emailVerifiedAt !== null || phoneVerifiedAt === null || phoneVerifiedAt <= createdAt;

/** Every session, link and notified browser of the row ends. */
export async function endWhatOpened(tx: Prisma.TransactionClient, customerId: string, now: Date) {
  await invalidateLiveResetTokens(tx, "customer", customerId, "password_changed", now);
  await accountTakenBack(tx, "customer", customerId, now);
  await revokeAllSessionsWithin(tx, "customer", customerId, now);
  await tx.pushSubscription.deleteMany({ where: { customerId } });
}

/** What the number's first proof takes off the row. */
export const NOT_HIS = { passwordHash: null, isGuest: true, emailVerifiedAt: null } as const;

/** Who is ordering: signed in, a row this order made, or a guest's row that was here before. */
export type Orderer = "session" | "new" | "known";

/** An order's number is confirmed by a code: that is the row's proof too, once. */
export async function numberProven(storeId: string, customerId: string, orderer: Orderer) {
  const db = await dbForStoreWrite(storeId);
  await db.$transaction(async (tx) => {
    const unproven = { id: customerId, storeId, phoneVerifiedAt: null };
    const row = await tx.customer.findFirst({ where: unproven, select: { createdAt: true } });
    if (!row) return;
    const now = new Date();
    const phoneVerifiedAt = orderer === "new" ? row.createdAt : now;
    await tx.customer.updateMany({ where: unproven, data: { phoneVerifiedAt } });
    if (orderer === "known") await endWhatOpened(tx, customerId, now);
  });
}
