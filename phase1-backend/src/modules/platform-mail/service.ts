/**
 * ق-427 — «رسائل لم تصل»: what was tried for a day and never went out, was refused outright, or
 * came back (ق-576).
 *
 * Sending again puts the row back at the head of its own day, under the same key: if the provider
 * did take it the first time and only its answer was lost, it says so and sends nothing twice.
 * A message whose link no longer opens stays where it is — its reader asks for a new one.
 */
import type { Prisma } from "@prisma/client";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import { signalOutboxWork } from "../../jobs/outbox-signal.js";
import { maskEmail, maskPhoneToLastFour } from "../../logging/redact.js";
import { ADDRESS_REFUSED } from "../../notifications/mail-returned.js";
import { linkExpired } from "../../notifications/outbox/attempts.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "../../services/list-page.js";
import { recordPlatformAuditEvent } from "../../services/platform-audit.service.js";

const FAILED_MAIL_KIND = "platform.mail.failed";
const RECENT_MS = 7 * 24 * 60 * 60 * 1000;
/** One press; the answer says how many are left for the next. */
const RESEND_LIMIT = 500;

/** Given up, or met no provider at all. */
const FAILED = {
  OR: [{ status: "dead_letter" }, { lastOutcome: "no_provider_configured" }],
} satisfies Prisma.NotificationOutboxWhereInput;

export async function failedMail(rawLimit: unknown, rawCursor: unknown, now = new Date()) {
  const limit = parseListLimit(rawLimit);
  const cursor = await readListCursor(FAILED_MAIL_KIND, rawCursor, {});
  const rows = await dbForPlatformDesk().notificationOutbox.findMany({
    where: { AND: [FAILED, keysetWhere("createdAt", "desc", cursor)] },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: { store: { select: { slug: true, name: true } } },
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(FAILED_MAIL_KIND, last.createdAt, last.id)
  );
  return {
    failed: page.map((row) => ({
      id: row.id,
      eventType: row.eventType,
      recipientKind: row.recipientKind,
      recipient:
        row.channel === "email"
          ? row.recipient && maskEmail(row.recipient)
          : maskPhoneToLastFour(row.recipient),
      store: row.store,
      attempts: row.attemptCount,
      reason: row.lastOutcome,
      createdAt: row.createdAt,
      failedAt: row.updatedAt,
      canResend: row.recipient !== null && !linkExpired(row, now),
    })),
    nextCursor,
  };
}

/** Back to the queue as a new message with its old key. */
async function requeue(actor: PlatformActor, ids: string[], label: string) {
  const sent = await dbForPlatformDesk().$transaction(async (tx) => {
    const { count } = await tx.notificationOutbox.updateMany({
      where: { id: { in: ids }, ...FAILED },
      data: {
        status: "pending",
        attemptCount: 0,
        firstAttemptAt: null,
        nextAttemptAt: new Date(),
        lastOutcome: null,
      },
    });
    if (count > 0)
      await recordPlatformAuditEvent(tx, {
        entityType: "mail",
        entityId: ids.length === 1 ? ids[0] : null,
        entityLabel: label,
        action: "mail_resent",
        actor,
        metadata: { count },
      });
    return count;
  });
  if (sent > 0) signalOutboxWork();
  return sent;
}

export async function resendFailedMail(actor: PlatformActor, mailId: string) {
  const row = /^[0-9a-f-]{36}$/i.test(mailId)
    ? await dbForPlatformDesk().notificationOutbox.findUnique({ where: { id: mailId } })
    : null;
  if (!row) throw new HttpError(404, "MAIL_NOT_FOUND", "الرسالة غير موجودة.");
  if (row.recipient === null || linkExpired(row, new Date()))
    throw new HttpError(
      409,
      "MAIL_NOT_RESENDABLE",
      "لا تُعاد هذه الرسالة: انتهت صلاحيّة رابطها، أو لم يعد لها عنوان."
    );
  const sent = await requeue(actor, [row.id], row.eventType);
  if (sent === 0)
    throw new HttpError(409, "MAIL_NOT_FAILED", "هذه الرسالة أُرسلت أو تنتظر الإرسال.");
  return { resent: sent };
}

export async function resendRecentFailures(actor: PlatformActor) {
  const now = new Date();
  const recent = {
    ...FAILED,
    // ق-576: pressed one by one, once the address is mended.
    NOT: { lastOutcome: { in: ADDRESS_REFUSED } },
    recipient: { not: null },
    createdAt: { gte: new Date(now.valueOf() - RECENT_MS) },
  } satisfies Prisma.NotificationOutboxWhereInput;
  const rows = await dbForPlatformDesk().notificationOutbox.findMany({
    where: recent,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: RESEND_LIMIT * 2,
    select: { id: true, eventType: true, payload: true, createdAt: true },
  });
  const open = rows.filter((row) => !linkExpired(row, now)).map((row) => row.id);
  const resent = await requeue(actor, open.slice(0, RESEND_LIMIT), "كلّ ما فشل هذا الأسبوع");
  return { resent, more: open.length > RESEND_LIMIT };
}
