/**
 * ق-417 — the address an account signs in and recovers with changes when BOTH mailboxes agree: a
 * link to the one it has, a link to the one it asks for, in either order. Until then nothing
 * changes. The platform owner and the market shopper hold such an address; the current password,
 * where the door asks for one, is that door's own check.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { sealSecret } from "../auth/secret-box.js";
import { prisma } from "../db/prisma.js";
import { signalOutboxWork } from "../jobs/outbox-signal.js";
import { publicUrl } from "../notifications/messaging-compliance.service.js";
import { isEmailProviderConfigured } from "../notifications/notification-provider.js";
import { invalidateLiveResetTokens, mintToken, sha256 } from "./password-reset/tokens.js";
import { recordPlatformAuditEvent } from "./platform-audit.service.js";
import { consumeStorefrontRateLimit } from "./storefront/rate-limit.js";

const EMAIL_CHANGE_EVENT = "account.email_change";
const TTL_HOURS = 24;
type Tx = Prisma.TransactionClient;
type AccountKind = "platform_owner" | "shopper";
type Side = "current" | "new";
const OPEN = { completedAt: null, cancelledAt: null };

interface PendingEmailChange {
  email: string;
  currentConfirmed: boolean;
  newConfirmed: boolean;
  expiresAt: Date;
}

/** What each account type does when both have agreed. */
const APPLY: Record<
  AccountKind,
  (tx: Tx, id: string, from: string, to: string) => Promise<number>
> = {
  platform_owner: async (tx, id, from, to) => {
    const { count } = await tx.platformOwner.updateMany({
      where: { id, email: from },
      data: { email: to },
    });
    if (count)
      await recordPlatformAuditEvent(tx, {
        entityType: "platform_account",
        entityId: id,
        entityLabel: "حساب مالك المنصة",
        action: "owner_email_changed",
        actor: { kind: "platform_owner", id },
        metadata: { from, to },
      });
    return count;
  },
  shopper: async (tx, id, from, to) =>
    (
      await tx.shopper.updateMany({
        where: { id, email: from },
        data: { email: to, emailVerifiedAt: new Date() },
      })
    ).count,
};

/** One request at a time per account: two presses would each write an open row. */
const lockAccount = (tx: Tx, kind: AccountKind, id: string) => {
  const key = `email-change:${kind}:${id}`;
  return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
};

function mail(tx: Tx, side: Side, to: string, token: string, newEmail: string) {
  const link = publicUrl(`/confirm-email-change?token=${encodeURIComponent(token)}`);
  return tx.notificationOutbox.create({
    data: {
      storeId: null,
      eventType: EMAIL_CHANGE_EVENT,
      recipientKind: "account",
      channel: "email",
      recipient: to,
      // Sealed like the reset link: the table keeps only the token's hash.
      payload: {
        side,
        newEmail,
        linkSealed: sealSecret("email-change-link", link!),
        hours: TTL_HOURS,
      },
    },
  });
}

/** Before the transaction: can the two mails go, and has he asked too often? */
export async function assertEmailChangeCanStart(kind: AccountKind, id: string) {
  if (!isEmailProviderConfigured() || publicUrl("/") === null)
    throw new HttpError(
      409,
      "EMAIL_CHANGE_NEEDS_MAIL",
      "تغيير البريد يحتاج رسالتي تأكيد، وإرسال البريد غير مفعّل على المنصة الآن."
    );
  await consumeStorefrontRateLimit({
    scope: "email_change",
    rawKey: `${kind}:${id}`,
    limit: 5,
    windowMs: 60 * 60 * 1000,
  });
}

/** Mails both links. Neither address changes here. */
export async function requestEmailChange(
  tx: Tx,
  account: { kind: AccountKind; id: string; email: string },
  newEmail: string
): Promise<PendingEmailChange> {
  const { kind, id, email: currentEmail } = account;
  await lockAccount(tx, kind, id);
  await cancelEmailChange(kind, id, tx);
  const [currentToken, newToken] = [mintToken(), mintToken()];
  const row = await tx.emailChangeRequest.create({
    data: {
      identityKind: kind,
      subjectId: id,
      currentEmail,
      newEmail,
      currentTokenHash: sha256(currentToken),
      newTokenHash: sha256(newToken),
      expiresAt: new Date(Date.now() + TTL_HOURS * 60 * 60 * 1000),
    },
  });
  await mail(tx, "current", currentEmail, currentToken, newEmail);
  await mail(tx, "new", newEmail, newToken, newEmail);
  signalOutboxWork();
  return view(row);
}

const view = (row: {
  newEmail: string;
  currentConfirmedAt: Date | null;
  newConfirmedAt: Date | null;
  expiresAt: Date;
}): PendingEmailChange => ({
  email: row.newEmail,
  currentConfirmed: row.currentConfirmedAt !== null,
  newConfirmed: row.newConfirmedAt !== null,
  expiresAt: row.expiresAt,
});

/** The change that waits for a confirmation, or null. */
export async function pendingEmailChange(kind: AccountKind, subjectId: string) {
  const row = await prisma.emailChangeRequest.findFirst({
    where: { identityKind: kind, subjectId, ...OPEN, expiresAt: { gt: new Date() } },
  });
  return row && view(row);
}

export async function cancelEmailChange(kind: AccountKind, subjectId: string, tx: Tx = prisma) {
  await tx.emailChangeRequest.updateMany({
    where: { identityKind: kind, subjectId, ...OPEN },
    data: { cancelledAt: new Date() },
  });
}

const deadLink = () =>
  new HttpError(
    400,
    "EMAIL_CHANGE_LINK_INVALID",
    "الرابط غير صالح أو انتهى. اطلب تغيير البريد من جديد من صفحة حسابك."
  );

/** One mailbox agrees. The second of the two applies the change, in the same transaction. */
export async function confirmEmailChange(token: string) {
  const tokenHash = sha256(token);
  return prisma.$transaction(async (tx) => {
    const found = await tx.emailChangeRequest.findFirst({
      where: { OR: [{ currentTokenHash: tokenHash }, { newTokenHash: tokenHash }] },
      select: { id: true, identityKind: true, subjectId: true },
    });
    if (!found) throw deadLink();
    const kind = found.identityKind as AccountKind;
    // Both links pressed at once: the second reads what the first wrote.
    await lockAccount(tx, kind, found.subjectId);
    const row = await tx.emailChangeRequest.findUniqueOrThrow({ where: { id: found.id } });
    const now = new Date();
    if (row.completedAt || row.cancelledAt || row.expiresAt <= now) throw deadLink();
    const side: Side = row.currentTokenHash === tokenHash ? "current" : "new";
    const agreed = {
      currentConfirmedAt: row.currentConfirmedAt ?? (side === "current" ? now : null),
      newConfirmedAt: row.newConfirmedAt ?? (side === "new" ? now : null),
    };
    const waitingFor: Side | null = !agreed.currentConfirmedAt
      ? "current"
      : !agreed.newConfirmedAt
        ? "new"
        : null;
    if (waitingFor === null) {
      if (!(await APPLY[kind](tx, row.subjectId, row.currentEmail, row.newEmail))) throw deadLink();
      // A recovery link already in the old mailbox is a link into this account.
      await invalidateLiveResetTokens(tx, kind, row.subjectId, "email_changed", now);
    }
    await tx.emailChangeRequest.update({
      where: { id: row.id },
      data: { ...agreed, completedAt: waitingFor === null ? now : null },
    });
    return waitingFor === null
      ? { state: "done" as const, email: row.newEmail }
      : { state: "waiting" as const, waitingFor };
  });
}
