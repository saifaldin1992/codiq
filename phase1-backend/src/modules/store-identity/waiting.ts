/**
 * ق-434 — a merchant who sent his document hears back. The owner is told once that a request waits
 * for him, a week before its time ends; one he did not answer in time is closed by itself: the
 * document is deleted as with any decision, the merchant reads why, and he may send it again.
 */
import { prisma } from "../../db/prisma.js";
import { dbForPlatformDesk, dbForStoreWrite } from "../../db/tenant-router.js";
import { signalOutboxWork } from "../../jobs/outbox-signal.js";
import { logger } from "../../logging/logger.js";
import { resolveSetting } from "../../services/config.service.js";
import { DOCUMENT_GONE, removeDocument } from "./document.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const AT_ONCE = 100;

/** A week's notice; for a short limit, half of it. */
const remindAfterDays = (days: number) => (days > 14 ? days - 7 : Math.floor(days / 2));

const unanswered = (days: number) =>
  `لم تُراجَع الوثيقة خلال ${days} يوماً، فأُغلق الطلب وحُذفت الصورة. أرسلها من جديد.`;

async function remindOwners(days: number, now: Date) {
  const since = new Date(now.getTime() - remindAfterDays(days) * DAY_MS);
  const due = { status: "pending", remindedAt: null, createdAt: { lte: since } };
  return prisma.$transaction(async (tx) => {
    const oldest = await tx.storeIdentityRequest.findFirst({
      where: due,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { createdAt: true },
    });
    if (!oldest) return 0;
    const { count } = await tx.storeIdentityRequest.updateMany({
      where: due,
      data: { remindedAt: now },
    });
    if (count === 0) return 0; // another worker told him
    const waiting = await tx.storeIdentityRequest.count({ where: { status: "pending" } });
    const owners = await tx.platformOwner.findMany({
      where: { isActive: true },
      select: { email: true },
    });
    await tx.notificationOutbox.createMany({
      data: owners.map(({ email }) => ({
        storeId: null,
        eventType: "identity.waiting",
        recipientKind: "account",
        channel: "email",
        recipient: email,
        payload: {
          waiting,
          sentAt: oldest.createdAt.toISOString(),
          closesAt: new Date(oldest.createdAt.getTime() + days * DAY_MS).toISOString(),
          path: "/platform/dashboard/identity",
        },
      })),
    });
    return count;
  });
}

async function closeUnanswered(days: number, now: Date) {
  const rows = await dbForPlatformDesk().storeIdentityRequest.findMany({
    where: { status: "pending", createdAt: { lte: new Date(now.getTime() - days * DAY_MS) } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: AT_ONCE,
    select: { id: true, storeId: true, objectKey: true },
  });
  let closed = 0;
  for (const row of rows) {
    const db = await dbForStoreWrite(row.storeId);
    const { count } = await db.storeIdentityRequest.updateMany({
      where: { id: row.id, status: "pending" }, // the owner may be deciding it now
      data: {
        ...DOCUMENT_GONE,
        status: "rejected",
        decidedAt: now,
        decisionNote: unanswered(days),
      },
    });
    if (count === 0) continue;
    closed += 1;
    logger.info("identity.request_unanswered", { storeId: row.storeId, requestId: row.id });
    await removeDocument(row.objectKey);
  }
  return closed;
}

export async function answerInTime(now = new Date()) {
  const days = Number((await resolveSetting("identity.review_days", {})).value);
  const closed = await closeUnanswered(days, now);
  const reminded = await remindOwners(days, now);
  if (reminded) signalOutboxWork();
  return { closed, reminded };
}
