/**
 * ق-420 — what is kept by a phone number or an address alone, with no account beside it. It goes
 * only once that number or address is nobody's any more, so both run AFTER the account's own rows
 * are emptied: the same person may be another store's customer, and that store keeps him.
 */
import type { Prisma } from "@prisma/client";
import { forgetPhoneRecord } from "../../services/orders/customer-reliability.js";

type Tx = Prisma.TransactionClient;

export async function forgetPhones(tx: Tx, phones: string[]) {
  const free = await tx.$queryRaw<{ phone: string }[]>`
    SELECT p.phone FROM unnest(${phones}::text[]) AS p (phone)
     WHERE NOT EXISTS (SELECT 1 FROM customers c WHERE c.phone_normalized = p.phone)
       AND NOT EXISTS (SELECT 1 FROM shoppers s WHERE s.phone_normalized = p.phone)`;
  const nobodys = free.map((row) => row.phone);
  if (!nobodys.length) return;
  await forgetPhoneRecord(tx, nobodys);
  await tx.$executeRaw`DELETE FROM market_contact_messages WHERE phone = ANY(${nobodys}::text[])`;
}

/** Mail about an account belongs to no store: its links, and the notices sent to its address. */
export async function forgetEmails(tx: Tx, addresses: string[]) {
  const emails = addresses.map((address) => address.trim().toLowerCase());
  await tx.$executeRaw`
    UPDATE notification_outbox o
       SET recipient = NULL, payload = '{}', claim_token = NULL,
           status = CASE WHEN o.status IN ('pending', 'processing', 'retry_scheduled')
                         THEN 'skipped' ELSE o.status END
     WHERE o.store_id IS NULL AND lower(o.recipient) = ANY(${emails}::text[])
       AND NOT EXISTS (
         SELECT 1 FROM (
           SELECT email FROM customers UNION ALL SELECT email FROM shoppers
           UNION ALL SELECT email FROM merchants UNION ALL SELECT email FROM staff
           UNION ALL SELECT email FROM platform_staff UNION ALL SELECT email FROM platform_owners
         ) AS live WHERE lower(live.email) = lower(o.recipient))`;
}
