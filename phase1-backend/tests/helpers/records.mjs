/**
 * ق-401: the tables that say what happened — written once, never changed or erased. Their triggers
 * are asked for by `db-foundation.integration`, and the server role's missing grants by
 * `db-role.integration` (`deploy/database/least-privilege.sql` names the same tables).
 */
export const RECORDS = [
  "coupon_redemptions",
  "customer_reliability_lookups",
  "incident_updates",
  "inventory_movements",
  "ledger_entries",
  "loyalty_entries",
  "market_payment_events",
  "merchant_payments",
  "merchant_team_events",
  "message_credit_entries",
  "order_status_events",
  "order_whatsapp_sends",
  "platform_audit_events",
  "settlements",
  "shopper_points_entries",
  "store_audit_events",
  "subscription_events",
  "subscription_payment_corrections",
  "subscription_payments",
];

/** ق-405, ق-420: the columns that name a customer in a record — emptied when he is forgotten. */
export const FORGOTTEN = [
  "customer_reliability_lookups.phone_normalized",
  "order_status_events.note",
  "order_whatsapp_sends.message_body",
  "order_whatsapp_sends.recipient_phone",
  "store_audit_events.entity_label",
  "store_audit_events.entity_secondary",
  "store_audit_events.metadata",
];
