/**
 * ق-420 — what the stores hold about a customer, table by table: who he was is emptied, what he
 * bought stays. Free text written on his orders goes whole, whoever wrote it: a name inside a
 * sentence cannot be found by looking for it. Amounts, order numbers, statuses, points and stock
 * are never named here.
 *
 * Every column of text or JSON in the database is searched for him by
 * `customer-erasure.integration`: a new table that names a customer fails there until it is here.
 */
import type { Prisma } from "@prisma/client";
import { ERASED_NAME } from "../../services/erased-name.js";

type Tx = Prisma.TransactionClient;
/** What stands in a text the database does not let be empty. */
const GONE = "محذوف";

/** His orders keep their number, their amounts and their governorate. */
async function forgetOrders(tx: Tx, orders: string[]) {
  await tx.$executeRaw`
    UPDATE store_orders SET customer_name = ${ERASED_NAME}, customer_email = NULL,
           recipient_phone = NULL, shipping_address_line1 = NULL, shipping_address_line2 = NULL,
           shipping_landmark = NULL, customer_note = NULL, second_phone = NULL
     WHERE id = ANY(${orders}::uuid[])`;
  await tx.$executeRaw`DELETE FROM meta_purchases WHERE order_id = ANY(${orders}::uuid[])`;
  await tx.$executeRaw`DELETE FROM order_tags WHERE order_id = ANY(${orders}::uuid[])`;
  await tx.$executeRaw`DELETE FROM order_notes WHERE order_id = ANY(${orders}::uuid[])`;
  await tx.$executeRaw`
    UPDATE order_status_events SET note = NULL
     WHERE order_id = ANY(${orders}::uuid[]) AND note IS NOT NULL`;
  await tx.$executeRaw`
    UPDATE order_whatsapp_sends SET recipient_phone = NULL, message_body = NULL
     WHERE order_id = ANY(${orders}::uuid[])`;
  await tx.$executeRaw`
    UPDATE order_ratings SET note = NULL, shopper_id = NULL
     WHERE order_id = ANY(${orders}::uuid[])`;
  await tx.$executeRaw`
    UPDATE inventory_reservations SET inspection_note = NULL
     WHERE order_id = ANY(${orders}::uuid[]) AND inspection_note IS NOT NULL`;
}

/** A return keeps what was returned and what was decided; a review keeps its stars. */
async function forgetReturnsAndReviews(tx: Tx, customers: string[]): Promise<string[]> {
  await tx.$executeRaw`
    UPDATE return_requests
       SET reason = ${GONE}, decision_note = CASE WHEN decision_note IS NULL THEN NULL
                                                  ELSE ${GONE} END
     WHERE customer_id = ANY(${customers}::uuid[])`;
  const photos = await tx.$queryRaw<{ key: string }[]>`
    DELETE FROM product_review_photos p USING product_reviews r
     WHERE r.id = p.review_id AND r.customer_id = ANY(${customers}::uuid[])
    RETURNING p.object_key AS key`;
  await tx.$executeRaw`
    UPDATE product_reviews
       SET body = NULL, hidden_reason = CASE WHEN hidden_reason IS NULL THEN NULL
                                             ELSE ${GONE} END
     WHERE customer_id = ANY(${customers}::uuid[])`;
  await tx.$executeRaw`
    UPDATE store_audit_events e SET metadata = '{}'
     WHERE e.metadata <> '{}' AND (
       (e.entity_type = 'return_request' AND e.entity_id IN (
          SELECT id FROM return_requests WHERE customer_id = ANY(${customers}::uuid[])))
       OR (e.entity_type = 'product_review' AND e.entity_id IN (
          SELECT id FROM product_reviews WHERE customer_id = ANY(${customers}::uuid[]))))`;
  await tx.$executeRaw`
    UPDATE store_audit_events
       SET entity_label = ${ERASED_NAME}, entity_secondary = NULL, metadata = '{}'
     WHERE entity_type = 'customer' AND entity_id = ANY(${customers}::uuid[])`;
  return photos.map((photo) => photo.key);
}

/**
 * Mail: what was sent about his orders and carts, and to him, keeps its place in the log (a scan
 * must not send it twice) and loses its address and its words; what was waiting is not sent.
 */
async function forgetMail(tx: Tx, customers: string[], orders: string[]) {
  const his = await tx.$queryRaw<{ store_id: string; email: string }[]>`
    SELECT store_id, email FROM customers
     WHERE id = ANY(${customers}::uuid[]) AND email IS NOT NULL
    UNION
    SELECT store_id, lower(btrim(customer_email)) FROM store_orders
     WHERE id = ANY(${orders}::uuid[]) AND customer_email IS NOT NULL`;
  const stores = his.map((row) => row.store_id);
  const emails = his.map((row) => row.email);
  await tx.$executeRaw`
    UPDATE notification_outbox o
       SET recipient = NULL, payload = '{}', claim_token = NULL,
           status = CASE WHEN o.status IN ('pending', 'processing', 'retry_scheduled')
                         THEN 'skipped' ELSE o.status END
     WHERE o.order_id = ANY(${orders}::uuid[])
        OR o.cart_id IN (
             SELECT id FROM shopping_carts WHERE customer_id = ANY(${customers}::uuid[]))
        OR (o.recipient_kind <> 'merchant' AND (o.store_id, lower(o.recipient)) IN (
              SELECT * FROM unnest(${stores}::uuid[], ${emails}::text[])))`;
  await tx.$executeRaw`
    DELETE FROM notification_unsubscribes WHERE (store_id, email_normalized) IN (
      SELECT * FROM unnest(${stores}::uuid[], ${emails}::text[]))`;
  await tx.$executeRaw`
    DELETE FROM notification_complaints WHERE (store_id, email_normalized) IN (
      SELECT * FROM unnest(${stores}::uuid[], ${emails}::text[]))`;
}

/** What only served him while he had an account. */
async function dropWhatServedHim(tx: Tx, customers: string[]): Promise<string[]> {
  const prescriptions = await tx.$queryRaw<{ key: string }[]>`
    DELETE FROM order_prescriptions WHERE customer_id = ANY(${customers}::uuid[])
    RETURNING object_key AS key`;
  await tx.$executeRaw`DELETE FROM customer_sessions WHERE customer_id = ANY(${customers}::uuid[])`;
  await tx.$executeRaw`
    DELETE FROM customer_addresses WHERE customer_id = ANY(${customers}::uuid[])`;
  await tx.$executeRaw`
    DELETE FROM customer_group_members WHERE customer_id = ANY(${customers}::uuid[])`;
  await tx.$executeRaw`DELETE FROM wishlist_items WHERE customer_id = ANY(${customers}::uuid[])`;
  await tx.$executeRaw`
    DELETE FROM push_subscriptions WHERE customer_id = ANY(${customers}::uuid[])`;
  await tx.$executeRaw`
    DELETE FROM password_reset_tokens WHERE subject_id = ANY(${customers}::uuid[])`;
  await tx.$executeRaw`
    DELETE FROM phone_codes p USING customers c
     WHERE c.id = ANY(${customers}::uuid[]) AND p.store_id = c.store_id
       AND p.destination IN (c.phone_normalized, c.email)`;
  await tx.$executeRaw`
    DELETE FROM verified_devices d USING customers c
     WHERE c.id = ANY(${customers}::uuid[]) AND d.store_id = c.store_id
       AND d.phone_normalized = c.phone_normalized`;
  await tx.$executeRaw`
    DELETE FROM cart_items WHERE cart_id IN (
      SELECT id FROM shopping_carts
       WHERE customer_id = ANY(${customers}::uuid[]) AND status = 'active')`;
  await tx.$executeRaw`
    UPDATE shopping_carts SET status = 'expired'
     WHERE customer_id = ANY(${customers}::uuid[]) AND status = 'active'`;
  return prescriptions.map((row) => row.key);
}

/** The rows of these customers, already locked. Answers the pictures that must be deleted. */
export async function forgetCustomers(tx: Tx, customers: string[]): Promise<string[]> {
  if (!customers.length) return [];
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM store_orders WHERE customer_id = ANY(${customers}::uuid[])`;
  const orders = rows.map((row) => row.id);
  await forgetMail(tx, customers, orders);
  await forgetOrders(tx, orders);
  const photos = await forgetReturnsAndReviews(tx, customers);
  const prescriptions = await dropWhatServedHim(tx, customers);
  // ق-505: whoever deleted him, his own request for it is answered.
  await tx.customerErasureRequest.updateMany({
    where: { customerId: { in: customers }, closedAt: null },
    data: { outcome: "erased", closedAt: new Date() },
  });
  await tx.$executeRaw`
    UPDATE customers
       SET full_name = ${ERASED_NAME}, email = NULL, phone = NULL, phone_normalized = NULL,
           phone_verified_at = NULL, email_verified_at = NULL, password_hash = NULL,
           birth_date = NULL, shopper_id = NULL,
           is_active = false, erased_at = now(), updated_at = now()
     WHERE id = ANY(${customers}::uuid[])`;
  return [...photos, ...prescriptions];
}
