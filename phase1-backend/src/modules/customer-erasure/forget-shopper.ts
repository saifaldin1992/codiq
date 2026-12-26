/**
 * ق-420 — what the MARKET holds about a shopper. His stores' rows are `forget-customers.ts`.
 * His points, payments and prize-wheel turns stay on a row that no longer says who he is.
 */
import type { Prisma } from "@prisma/client";
import { forgetConversations } from "../messaging/forget.js";
import { forgetCustomers } from "./forget-customers.js";
import { forgetEmails, forgetPhones } from "./forget-contacts.js";

type Tx = Prisma.TransactionClient;

/** A ticket keeps its number, its kind and its dates — how the store answered — and no words. */
async function forgetTickets(tx: Tx, shopperId: string): Promise<string[]> {
  const files = await tx.$queryRaw<{ key: string }[]>`
    DELETE FROM support_ticket_attachments a USING support_tickets t
     WHERE t.id = a.ticket_id AND t.shopper_id = ${shopperId}::uuid
    RETURNING a.object_key AS key`;
  await tx.$executeRaw`
    UPDATE support_ticket_comments SET body = 'محذوف'
     WHERE ticket_id IN (SELECT id FROM support_tickets WHERE shopper_id = ${shopperId}::uuid)`;
  await tx.$executeRaw`
    UPDATE support_tickets
       SET subject = NULL, description = 'حُذف نصّ التذكرة مع حساب صاحبها.', shopper_id = NULL,
           status = 'closed', closed_at = COALESCE(closed_at, now())
     WHERE shopper_id = ${shopperId}::uuid`;
  return files.map((file) => file.key);
}

/** Lists, links and devices that only served him. */
async function dropWhatServedHim(tx: Tx, shopperId: string) {
  // A prize not collected goes back: nobody is left to collect it.
  await tx.$executeRaw`
    UPDATE wheel_wins SET status = 'cancelled'
     WHERE shopper_id = ${shopperId}::uuid AND status = 'pending'`;
  await tx.$executeRaw`UPDATE wheel_wins SET note = NULL WHERE shopper_id = ${shopperId}::uuid`;
  // A payment link still in the partner's hands is answered «refund», not opened.
  await tx.$executeRaw`
    UPDATE checkout_tokens SET status = 'replaced'
     WHERE shopper_id = ${shopperId}::uuid AND status = 'issued'`;
  await tx.$executeRaw`
    UPDATE market_app_feedback SET note = NULL, shopper_id = NULL
     WHERE shopper_id = ${shopperId}::uuid`;
  await tx.$executeRaw`DELETE FROM shopper_sessions WHERE shopper_id = ${shopperId}::uuid`;
  await tx.$executeRaw`DELETE FROM shopper_addresses WHERE shopper_id = ${shopperId}::uuid`;
  await tx.$executeRaw`DELETE FROM shopper_partner_links WHERE shopper_id = ${shopperId}::uuid`;
  await tx.$executeRaw`DELETE FROM push_subscriptions WHERE shopper_id = ${shopperId}::uuid`;
  await tx.$executeRaw`DELETE FROM market_carts WHERE shopper_id = ${shopperId}::uuid`;
  await tx.$executeRaw`
    DELETE FROM shopper_favourite_products WHERE shopper_id = ${shopperId}::uuid`;
  await tx.$executeRaw`DELETE FROM shopper_followed_stores WHERE shopper_id = ${shopperId}::uuid`;
  await tx.$executeRaw`DELETE FROM shopper_inbox_reads WHERE shopper_id = ${shopperId}::uuid`;
  await tx.$executeRaw`DELETE FROM shopper_inbox_state WHERE shopper_id = ${shopperId}::uuid`;
  await tx.$executeRaw`DELETE FROM shopper_marketing_pushes WHERE shopper_id = ${shopperId}::uuid`;
  await tx.$executeRaw`DELETE FROM market_contact_messages WHERE shopper_id = ${shopperId}::uuid`;
}

/** The links mailed for the account itself. Answers every address they were for. */
async function forgetAccountLinks(tx: Tx, shopperId: string): Promise<string[]> {
  const confirmations = await tx.$queryRaw<{ email: string }[]>`
    DELETE FROM shopper_email_confirmations WHERE shopper_id = ${shopperId}::uuid RETURNING email`;
  const changes = await tx.$queryRaw<{ emails: string[] }[]>`
    DELETE FROM email_change_requests WHERE subject_id = ${shopperId}::uuid
    RETURNING ARRAY[current_email, new_email] AS emails`;
  await tx.$executeRaw`DELETE FROM password_reset_tokens WHERE subject_id = ${shopperId}::uuid`;
  await tx.$executeRaw`
    DELETE FROM phone_codes p USING shoppers s
     WHERE s.id = ${shopperId}::uuid AND p.store_id IS NULL AND p.destination = s.phone_normalized`;
  return [...confirmations.map((row) => row.email), ...changes.flatMap((row) => row.emails)];
}

/** The shopper and the stores' rows made for him, all locked. Answers the pictures to delete. */
export async function forgetShopper(
  tx: Tx,
  shopperId: string,
  customers: string[]
): Promise<string[]> {
  const [shopper] = await tx.$queryRaw<
    { phone: string; email: string | null; avatar: string | null }[]
  >`SELECT phone_normalized AS phone, email, avatar_object_key AS avatar
      FROM shoppers WHERE id = ${shopperId}::uuid`;
  await forgetConversations(tx, customers, shopperId);
  const pictures = await forgetCustomers(tx, customers);
  const files = await forgetTickets(tx, shopperId);
  await dropWhatServedHim(tx, shopperId);
  const addresses = await forgetAccountLinks(tx, shopperId);
  await tx.$executeRaw`
    UPDATE shoppers
       SET phone_normalized = NULL, full_name = NULL, email = NULL, password_hash = NULL,
           email_verified_at = NULL, phone_verified_at = NULL, gender = NULL,
           interests = '{}', avatar_object_key = NULL,
           avatar_content_type = NULL, avatar_byte_size = NULL, last_login_at = NULL,
           is_active = false, erased_at = now(), updated_at = now()
     WHERE id = ${shopperId}::uuid`;
  await forgetPhones(tx, [shopper.phone]);
  await forgetEmails(tx, [...addresses, ...(shopper.email ? [shopper.email] : [])]);
  return [...pictures, ...files, ...(shopper.avatar ? [shopper.avatar] : [])];
}
