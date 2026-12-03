/**
 * The owner's hand on a shopper's support ticket (a reply, an escalation, a close) is a platform
 * action on a merchant's customer relationship, so it is written to the platform audit log in the
 * same transaction as the change: «who closed this ticket, and when» is answered from the log.
 */
import type { Prisma } from "@prisma/client";
import { recordPlatformAuditEvent } from "../../services/platform-audit.service.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";

export function auditTicket(
  tx: Prisma.TransactionClient,
  actor: PlatformActor,
  ticket: { id: string; number: number },
  action: "support_ticket_replied" | "support_ticket_escalated" | "support_ticket_closed",
  metadata: Prisma.InputJsonValue = {}
) {
  return recordPlatformAuditEvent(tx, {
    entityType: "support_ticket",
    entityId: ticket.id,
    entityLabel: `تذكرة رقم ${ticket.number}`,
    action,
    actor,
    metadata,
  });
}
