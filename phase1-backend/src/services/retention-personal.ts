/**
 * ق-420 — what names a customer has a date to go. The windows are in `retention.ts`; the job that
 * runs these, batch by batch, is `retention-job.ts`.
 *
 * A picture goes from storage FIRST and its row after: a storage outage leaves the row, and the
 * next pass finds it again. Two of these tables are records (ق-401): there the column that names
 * him is emptied and the row stays.
 */
import { prisma } from "../db/prisma.js";
import { RETENTION_DAYS } from "./retention.js";
import { deleteObjectsOrThrow } from "./storage/erasure-notes.js";

export interface Sweep {
  readonly table: string;
  readonly retentionDays: number;
  /** Clears at most `limit` rows older than `cutoff`; returns how many went. */
  deleteBatch(cutoff: Date, limit: number): Promise<number>;
}

type Stored = { id: string; key: string };

async function prescriptions(cutoff: Date, limit: number) {
  const due = await prisma.$queryRaw<Stored[]>`
    SELECT p.id, p.object_key AS key
      FROM order_prescriptions p JOIN store_orders o ON o.id = p.order_id
     WHERE o.status IN ('completed', 'returned', 'cancelled', 'rejected')
       AND o.status_updated_at <= ${cutoff}
     LIMIT ${limit}`;
  await deleteObjectsOrThrow(due.map((row) => row.key));
  return prisma.$executeRaw`
    DELETE FROM order_prescriptions WHERE id = ANY(${due.map((row) => row.id)}::uuid[])`;
}

async function ticketAttachments(cutoff: Date, limit: number) {
  const due = await prisma.$queryRaw<Stored[]>`
    SELECT a.id, a.object_key AS key
      FROM support_ticket_attachments a JOIN support_tickets t ON t.id = a.ticket_id
     WHERE t.status = 'closed' AND t.closed_at <= ${cutoff}
     LIMIT ${limit}`;
  await deleteObjectsOrThrow(due.map((row) => row.key));
  return prisma.$executeRaw`
    DELETE FROM support_ticket_attachments WHERE id = ANY(${due.map((row) => row.id)}::uuid[])`;
}

export const PERSONAL_SWEEPS: readonly Sweep[] = [
  {
    table: "order_prescriptions",
    retentionDays: RETENTION_DAYS.prescriptionImages,
    deleteBatch: prescriptions,
  },
  {
    table: "support_ticket_attachments",
    retentionDays: RETENTION_DAYS.ticketAttachments,
    deleteBatch: ticketAttachments,
  },
  {
    table: "market_contact_messages",
    retentionDays: RETENTION_DAYS.contactMessagesHandled,
    deleteBatch: (cutoff, limit) => prisma.$executeRaw`
      DELETE FROM market_contact_messages WHERE id IN (
        SELECT id FROM market_contact_messages
        WHERE status = 'handled' AND handled_at <= ${cutoff}
        LIMIT ${limit}
      )`,
  },
  {
    table: "order_whatsapp_sends (number and words)",
    retentionDays: RETENTION_DAYS.phonesInRecords,
    deleteBatch: (cutoff, limit) => prisma.$executeRaw`
      UPDATE order_whatsapp_sends SET recipient_phone = NULL, message_body = NULL WHERE id IN (
        SELECT id FROM order_whatsapp_sends
        WHERE created_at <= ${cutoff} AND num_nonnulls(recipient_phone, message_body) > 0
        LIMIT ${limit}
      )`,
  },
  {
    table: "customer_reliability_lookups (number)",
    retentionDays: RETENTION_DAYS.phonesInRecords,
    deleteBatch: (cutoff, limit) => prisma.$executeRaw`
      UPDATE customer_reliability_lookups SET phone_normalized = NULL WHERE id IN (
        SELECT id FROM customer_reliability_lookups
        WHERE created_at <= ${cutoff} AND phone_normalized IS NOT NULL
        LIMIT ${limit}
      )`,
  },
  {
    table: "password_reset_tokens",
    retentionDays: RETENTION_DAYS.passwordResetTokens,
    deleteBatch: (cutoff, limit) => prisma.$executeRaw`
      DELETE FROM password_reset_tokens WHERE id IN (
        SELECT id FROM password_reset_tokens WHERE created_at <= ${cutoff} LIMIT ${limit}
      )`,
  },
  {
    table: "phone_codes",
    retentionDays: RETENTION_DAYS.phoneCodes,
    deleteBatch: (cutoff, limit) => prisma.$executeRaw`
      DELETE FROM phone_codes WHERE id IN (
        SELECT id FROM phone_codes WHERE created_at <= ${cutoff} LIMIT ${limit}
      )`,
  },
  {
    table: "verified_devices",
    retentionDays: RETENTION_DAYS.verifiedDevices,
    deleteBatch: (cutoff, limit) => prisma.$executeRaw`
      DELETE FROM verified_devices WHERE id IN (
        SELECT id FROM verified_devices WHERE last_used_at <= ${cutoff} LIMIT ${limit}
      )`,
  },
  {
    table: "platform_known_devices",
    retentionDays: RETENTION_DAYS.platformDevices,
    deleteBatch: (cutoff, limit) => prisma.$executeRaw`
      DELETE FROM platform_known_devices WHERE id IN (
        SELECT id FROM platform_known_devices WHERE last_used_at <= ${cutoff} LIMIT ${limit}
      )`,
  },
  {
    table: "platform_fault_hours",
    retentionDays: RETENTION_DAYS.platformWatch,
    deleteBatch: (cutoff, limit) => prisma.$executeRaw`
      DELETE FROM platform_fault_hours WHERE hour IN (
        SELECT hour FROM platform_fault_hours WHERE hour <= ${cutoff} LIMIT ${limit}
      )`,
  },
  {
    // The newest stays whatever its age: a platform whose backups stopped must keep saying so.
    table: "platform_backups",
    retentionDays: RETENTION_DAYS.platformWatch,
    deleteBatch: (cutoff, limit) => prisma.$executeRaw`
      DELETE FROM platform_backups WHERE finished_at IN (
        SELECT finished_at FROM platform_backups
        WHERE finished_at <= ${cutoff}
          AND finished_at < (SELECT max(finished_at) FROM platform_backups)
        LIMIT ${limit}
      )`,
  },
  {
    table: "platform_faults",
    retentionDays: RETENTION_DAYS.platformWatch,
    deleteBatch: (cutoff, limit) => prisma.$executeRaw`
      DELETE FROM platform_faults WHERE id IN (
        SELECT id FROM platform_faults WHERE last_at <= ${cutoff} LIMIT ${limit}
      )`,
  },
  {
    table: "platform_sign_in_tries",
    retentionDays: RETENTION_DAYS.platformWatch,
    deleteBatch: (cutoff, limit) => prisma.$executeRaw`
      DELETE FROM platform_sign_in_tries WHERE id IN (
        SELECT id FROM platform_sign_in_tries WHERE last_at <= ${cutoff} LIMIT ${limit}
      )`,
  },
  {
    table: "platform_alert_log",
    retentionDays: RETENTION_DAYS.platformWatch,
    deleteBatch: (cutoff, limit) => prisma.$executeRaw`
      DELETE FROM platform_alert_log WHERE id IN (
        SELECT id FROM platform_alert_log WHERE opened_at <= ${cutoff} LIMIT ${limit}
      )`,
  },
];
