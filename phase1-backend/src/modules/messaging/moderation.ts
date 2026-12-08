/**
 * Messaging ر-ب — reports and escalation: the only ways the platform reaches into a conversation
 * between a store and its customer (spec §٢-١, §٦; ق-264).
 *
 * REPORT (Samsung Members «report»): either side flags one message the OTHER side wrote. The
 * moderators (`messages.moderate`) see that message — the one the reporter chose to show — and
 * remove it or dismiss the report. They do not see the conversation around it.
 *
 * ESCALATE (Samsung's «escalate to a supervisor»): either side hands the conversation to Codiq
 * support, with a reason. Only an escalated conversation can be opened by a moderator, and every
 * opening is written to the platform audit log, as every reply and the closing are. A moderator
 * writes in it as «دعم Codiq»; the two parties see that support was called in, and when it is done.
 */
import { Prisma } from "@prisma/client";
import { dbForPlatformDesk, dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { recordPlatformAuditEvent } from "../../services/platform-audit.service.js";
import {
  cursorDate,
  decodeListCursor,
  encodeListCursor,
  pageOf,
  parseListLimit,
} from "../../services/list-page.js";
import {
  BUYER_AUTHORS,
  conversationFor,
  conversationView,
  isBuyer,
  isUuid,
  MESSAGE_SELECT,
  type Party,
} from "./access.js";
import { append, limit } from "./thread.js";

const REPORTS_KIND = "message-reports";
const ESCALATIONS_KIND = "escalations";

/** The human authors on the OTHER side of this party — the only messages it may report. */
const otherSide = (party: Party) => (isBuyer(party) ? ["merchant", "staff"] : BUYER_AUTHORS);
const reporterOf = (party: Party) =>
  party.side === "shopper"
    ? { reporterKind: "shopper", reporterId: party.shopperId }
    : party.side === "customer"
      ? { reporterKind: "customer", reporterId: party.customerId }
      : { reporterKind: "store", reporterId: party.storeId };

export async function reportMessage(
  party: Party,
  conversationId: string,
  messageId: string,
  input: { reason: string; note?: string }
) {
  const row = await conversationFor(party, conversationId);
  const notFound = new HttpError(404, "MESSAGE_NOT_FOUND", "الرسالة غير موجودة.");
  if (!isUuid(messageId)) throw notFound;
  const db = await dbForStoreWrite(row.storeId);
  const message = await db.conversationMessage.findFirst({
    where: { id: messageId, conversationId: row.id },
    select: { id: true, authorKind: true },
  });
  if (!message) throw notFound;
  if (!otherSide(party).includes(message.authorKind))
    throw new HttpError(422, "REPORT_NOT_ALLOWED", "تُبلغ عن رسالة كتبها الطرف الآخر فقط.");
  const reporter = reporterOf(party);
  await limit("message_report", reporter.reporterId, 20, 24 * 60 * 60 * 1000);
  try {
    await db.conversationReport.create({
      data: {
        conversationId: row.id,
        storeId: row.storeId,
        messageId,
        ...reporter,
        reason: input.reason,
        note: input.note || null,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      throw new HttpError(409, "ALREADY_REPORTED", "أبلغت عن هذه الرسالة من قبل.");
    throw error;
  }
  return { reported: true };
}

const ESCALATED_NOTE = "رُفعت هذه المحادثة إلى دعم Codiq، وسيطّلع عليها فريق الدعم ويردّ هنا.";
const RESOLVED_NOTE = "أنهى دعم Codiq متابعة هذه المحادثة.";
const system = (body: string) => ({
  author: { kind: "assistant" as const },
  draft: { kind: "system" as const, body },
});

export async function escalate(party: Party, conversationId: string, reason: string) {
  const row = await conversationFor(party, conversationId);
  const current = await (
    await dbForStore(row.storeId)
  ).conversation.findUniqueOrThrow({
    where: { id: row.id },
    select: { escalatedAt: true, escalationResolvedAt: true },
  });
  if (current.escalatedAt && !current.escalationResolvedAt)
    throw new HttpError(409, "ALREADY_ESCALATED", "المحادثة مرفوعة إلى دعم Codiq بالفعل.");
  await limit("message_escalate", reporterOf(party).reporterId, 5, 24 * 60 * 60 * 1000);
  const at = new Date();
  await append(row, [system(ESCALATED_NOTE)], {
    escalatedAt: at,
    escalatedBy: party.side,
    escalationReason: reason,
    escalationResolvedAt: null,
  });
  return {
    conversation: conversationView(
      party,
      { ...row, escalatedAt: at, escalationResolvedAt: null },
      new Date(8.64e15)
    ),
  };
}

function keyset(kind: string, cursorText: string | undefined, field: string) {
  const cursor = decodeListCursor(kind, cursorText);
  const at = cursor ? cursorDate(cursor) : null;
  return cursor && at
    ? { OR: [{ [field]: { lt: at } }, { [field]: at, id: { lt: cursor.id } }] }
    : {};
}

/** The moderators' queue: each report with the one message it is about. */
export async function reportQueue(query: { status?: string; cursor?: string; limit?: unknown }) {
  const max = parseListLimit(query.limit, 50, 20);
  const rows = await dbForPlatformDesk().conversationReport.findMany({
    where: { status: query.status ?? "open", ...keyset(REPORTS_KIND, query.cursor, "createdAt") },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: max + 1,
    select: {
      id: true,
      reason: true,
      note: true,
      status: true,
      reporterKind: true,
      decidedAt: true,
      createdAt: true,
      conversation: { select: { store: { select: { slug: true, name: true } } } },
      message: { select: { authorKind: true, body: true, createdAt: true, deletedAt: true } },
    },
  });
  const { page, nextCursor } = pageOf(rows, max, (last) =>
    encodeListCursor(REPORTS_KIND, last.createdAt, last.id)
  );
  return {
    reports: page.map(({ conversation, message, ...report }) => ({
      ...report,
      store: conversation.store,
      // The moderator sees what was written — also when its author has since hidden it.
      message: { ...message, removed: Boolean(message.deletedAt), deletedAt: undefined },
    })),
    nextCursor,
  };
}

/**
 * Remove the message, or dismiss the report. Removing hides it as its author's own delete does
 * (the text goes, the place stays) and settles every open report on it at once.
 */
export async function decideReport(actor: PlatformActor, reportId: string, decision: string) {
  const notFound = new HttpError(404, "REPORT_NOT_FOUND", "البلاغ غير موجود.");
  if (!isUuid(reportId)) throw notFound;
  const report = await dbForPlatformDesk().conversationReport.findUnique({
    where: { id: reportId },
    select: { id: true, status: true, storeId: true, messageId: true },
  });
  if (!report) throw notFound;
  if (report.status !== "open")
    throw new HttpError(409, "REPORT_ALREADY_DECIDED", "بُتّ في هذا البلاغ من قبل.");
  const status = decision === "remove" ? "removed" : "dismissed";
  const decided = { status, decidedKind: actor.kind, decidedId: actor.id, decidedAt: new Date() };
  await (
    await dbForStoreWrite(report.storeId)
  ).$transaction(async (tx) => {
    if (status === "removed") {
      await tx.conversationMessage.update({
        where: { id: report.messageId },
        data: { deletedAt: decided.decidedAt },
      });
      await tx.conversationReport.updateMany({
        where: { messageId: report.messageId, status: "open" },
        data: decided,
      });
    } else await tx.conversationReport.update({ where: { id: report.id }, data: decided });
    await recordPlatformAuditEvent(tx, {
      entityType: "conversation",
      entityId: report.id,
      entityLabel: "بلاغ عن رسالة",
      action: "message_report_decided",
      actor,
      metadata: { decision: status, messageId: report.messageId },
    });
  });
  return { report: { id: report.id, status } };
}

/** Conversations handed to support: who, when, why — and nothing of what was said. */
export async function escalationQueue(query: { state?: string; cursor?: string; limit?: unknown }) {
  const max = parseListLimit(query.limit, 50, 20);
  const rows = await dbForPlatformDesk().conversation.findMany({
    where: {
      escalatedAt: { not: null },
      escalationResolvedAt: query.state === "resolved" ? { not: null } : null,
      ...keyset(ESCALATIONS_KIND, query.cursor, "escalatedAt"),
    },
    orderBy: [{ escalatedAt: "desc" }, { id: "desc" }],
    take: max + 1,
    select: {
      id: true,
      escalatedAt: true,
      escalatedBy: true,
      escalationReason: true,
      escalationResolvedAt: true,
      store: { select: { slug: true, name: true } },
    },
  });
  const { page, nextCursor } = pageOf(rows, max, (last) =>
    encodeListCursor(ESCALATIONS_KIND, last.escalatedAt!, last.id)
  );
  return { escalations: page, nextCursor };
}

async function escalated(conversationId: string) {
  const notFound = new HttpError(404, "CONVERSATION_NOT_FOUND", "المحادثة غير موجودة.");
  if (!isUuid(conversationId)) throw notFound;
  // Only a conversation one of its parties escalated: any other is not support's to open.
  const row = await dbForPlatformDesk().conversation.findFirst({
    where: { id: conversationId, escalatedAt: { not: null } },
    select: {
      id: true,
      storeId: true,
      escalatedAt: true,
      escalatedBy: true,
      escalationReason: true,
      escalationResolvedAt: true,
      store: { select: { slug: true, name: true } },
      shopper: { select: { fullName: true } },
      customer: { select: { fullName: true } },
    },
  });
  if (!row) throw notFound;
  return row;
}

const audit = (
  tx: Prisma.TransactionClient,
  actor: PlatformActor,
  row: { id: string; store: { name: string } },
  action:
    "conversation_opened" | "conversation_support_replied" | "conversation_escalation_resolved"
) =>
  recordPlatformAuditEvent(tx, {
    entityType: "conversation",
    entityId: row.id,
    entityLabel: `محادثة متجر ${row.store.name}`,
    action,
    actor,
  });

/** Opening an escalated conversation — every opening is a line in the audit log. */
const ESCALATED_MESSAGES_KIND = "escalated-messages";
const ESCALATED_PAGE = 100;

/** Newest first, a page at a time — the same keyset as every other thread. */
function escalatedPage(tx: Prisma.TransactionClient, conversationId: string, cursorText?: string) {
  const cursor = decodeListCursor(ESCALATED_MESSAGES_KIND, cursorText);
  const at = cursor ? cursorDate(cursor) : null;
  return tx.conversationMessage.findMany({
    where: {
      conversationId,
      ...(cursor && at
        ? { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: ESCALATED_PAGE + 1,
    select: MESSAGE_SELECT,
  });
}

/** Every page read is an opening, and is written to the audit log before it is read. */
export async function openEscalated(
  actor: PlatformActor,
  conversationId: string,
  cursorText?: string
) {
  const row = await escalated(conversationId);
  const db = await dbForStoreWrite(row.storeId);
  const rows = await db.$transaction(async (tx) => {
    await audit(tx, actor, row, "conversation_opened");
    return escalatedPage(tx, row.id, cursorText);
  });
  const { page, nextCursor } = pageOf(rows, ESCALATED_PAGE, (last) =>
    encodeListCursor(ESCALATED_MESSAGES_KIND, last.createdAt, last.id)
  );
  const { shopper, customer, ...conversation } = row;
  return {
    conversation: {
      ...conversation,
      customerName: shopper?.fullName ?? customer?.fullName ?? "زبون",
    },
    // Support sees what the parties see: a deleted message is a deleted message.
    messages: page.reverse().map((message) => ({
      id: message.id,
      authorKind: message.authorKind,
      mine: message.authorKind === "support",
      kind: message.kind,
      body: message.deletedAt ? "" : message.body,
      deleted: Boolean(message.deletedAt),
      createdAt: message.createdAt,
    })),
    nextCursor,
  };
}

export async function supportReply(actor: PlatformActor, conversationId: string, body: string) {
  const row = await escalated(conversationId);
  if (row.escalationResolvedAt)
    throw new HttpError(409, "ESCALATION_RESOLVED", "أُنهيت متابعة الدعم لهذه المحادثة.");
  await append(row, [{ author: { kind: "support", id: actor.id }, draft: { kind: "text", body } }]);
  await (
    await dbForStoreWrite(row.storeId)
  ).$transaction((tx) => audit(tx, actor, row, "conversation_support_replied"));
  return { sent: true };
}

export async function resolveEscalation(actor: PlatformActor, conversationId: string) {
  const row = await escalated(conversationId);
  if (row.escalationResolvedAt)
    throw new HttpError(409, "ESCALATION_RESOLVED", "أُنهيت متابعة الدعم لهذه المحادثة.");
  const at = new Date();
  await append(row, [system(RESOLVED_NOTE)], { escalationResolvedAt: at });
  await (
    await dbForStoreWrite(row.storeId)
  ).$transaction((tx) => audit(tx, actor, row, "conversation_escalation_resolved"));
  return { escalation: { id: row.id, resolvedAt: at } };
}
