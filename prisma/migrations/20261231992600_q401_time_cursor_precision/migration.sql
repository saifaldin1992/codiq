-- ق-401 — every time a list pages by is stored as precisely as its cursor can say it.
--
-- A page's cursor carries a JavaScript date: milliseconds. A column that keeps microseconds holds
-- rows the cursor cannot name, so the next page repeats the last row or skips its neighbours
-- (ق-242 fixed the lists of the time; these are the ones written since, and the subscription
-- columns whose model already said three digits). keyset-index.guard now asks it of every cursor.
-- rollback: precision only — the released code reads and writes the same instants, to the
-- millisecond a JavaScript date can hold.
ALTER TABLE "conversation_messages" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "conversation_reports" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "conversations"
  ALTER COLUMN "escalated_at" TYPE timestamptz(3),
  ALTER COLUMN "last_message_at" TYPE timestamptz(3);
ALTER TABLE "customer_identities" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "market_app_feedback" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "market_contact_messages" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "market_deals" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "market_payments" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "market_reels"
  ALTER COLUMN "created_at" TYPE timestamptz(3),
  ALTER COLUMN "published_at" TYPE timestamptz(3);
ALTER TABLE "order_ratings" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "order_status_events" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "platform_broadcast_recipients" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "platform_broadcasts" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "platform_thread_messages" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "platform_threads" ALTER COLUMN "last_message_at" TYPE timestamptz(3);
ALTER TABLE "return_requests" ALTER COLUMN "decided_at" TYPE timestamptz(3);
ALTER TABLE "shopper_coupons" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "shopper_favourite_products" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "shopper_followed_stores" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "shopper_points_entries" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "shoppers" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "store_orders" ALTER COLUMN "status_updated_at" TYPE timestamptz(3);
ALTER TABLE "store_saved_replies" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "stores" ALTER COLUMN "market_status_at" TYPE timestamptz(3);
ALTER TABLE "support_ticket_comments" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "support_tickets" ALTER COLUMN "updated_at" TYPE timestamptz(3);
ALTER TABLE "team_messages" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "wheel_spins" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "wheel_wins" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "merchant_subscriptions"
  ALTER COLUMN "paid_through" TYPE timestamptz(3),
  ALTER COLUMN "billing_state_at" TYPE timestamptz(3);
ALTER TABLE "subscription_events" ALTER COLUMN "created_at" TYPE timestamptz(3);
ALTER TABLE "subscription_payments"
  ALTER COLUMN "created_at" TYPE timestamptz(3),
  ALTER COLUMN "paid_through_after" TYPE timestamptz(3),
  ALTER COLUMN "paid_through_before" TYPE timestamptz(3);
