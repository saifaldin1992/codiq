/** ق-420 — what a deleted account leaves of its conversations: nothing. */
import type { Prisma } from "@prisma/client";

/** Conversations leave whole, with what was mailed about them: a chat has two sides or none. */
export async function forgetConversations(
  tx: Prisma.TransactionClient,
  customers: string[],
  shopperId: string | null
) {
  const gone = await tx.$queryRaw<{ id: string }[]>`
    DELETE FROM conversations
     WHERE customer_id = ANY(${customers}::uuid[]) OR shopper_id = ${shopperId}::uuid
    RETURNING id::text AS id`;
  await tx.$executeRaw`
    UPDATE notification_outbox
       SET recipient = NULL, payload = '{}', claim_token = NULL,
           status = CASE WHEN status IN ('pending', 'processing', 'retry_scheduled')
                         THEN 'skipped' ELSE status END
     WHERE event_type = 'message.unread'
       AND split_part(dedupe_key, ':', 2) = ANY(${gone.map((row) => row.id)}::text[])`;
}
