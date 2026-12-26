-- What the server's role, codiq_app, may do: read and write ROWS, add to the records and never
-- change them, and stop waiting after a time. Migrations and backups run as the owner.
--
-- The code needs nothing more (no DDL anywhere under phase1-backend/src), so this is exactly the
-- least that runs it — and all a query could do if one were ever subverted.
--
-- WHO APPLIES IT (ق-402): `pnpm phase1:db:migrate`, after every migration. With
-- CODIQ_APP_DB_PASSWORD set it creates the role first; without the role and without the password
-- it does nothing. By hand, as the owner: CREATE ROLE codiq_app LOGIN PASSWORD '…'; then
--   psql "$CODIQ_POSTGRES_URL_UNPOOLED" -v ON_ERROR_STOP=1 -f deploy/database/least-privilege.sql
-- Re-running is safe: every statement is idempotent. `pnpm db:role` proves all of it.

-- Nobody but the owner creates objects in the schema.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO codiq_app;

-- Rows: read and write. No TRUNCATE, no REFERENCES, no TRIGGER.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO codiq_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO codiq_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO codiq_app;

-- Tables the next migrations create get the same grants automatically
-- (this applies to objects created by the role running this script: the owner).
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO codiq_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO codiq_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO codiq_app;

-- Migration history is the owner's.
REVOKE INSERT, UPDATE, DELETE ON TABLE _prisma_migrations FROM codiq_app;

-- RECORDS ARE WRITTEN ONCE. Money, stock, points and who did what: the role may add a line; it may
-- never change or erase one. Their triggers refuse it to everyone; this refuses it before that.
-- `db-foundation.integration` holds the list of records and compares it with this one.
REVOKE UPDATE, DELETE ON TABLE
  coupon_redemptions, customer_reliability_lookups, incident_updates, inventory_movements,
  ledger_entries, loyalty_entries, market_payment_events, merchant_payments,
  merchant_team_events, message_credit_entries, order_status_events, order_whatsapp_sends, platform_audit_events,
  settlements, shopper_points_entries, store_audit_events, subscription_events,
  subscription_payment_corrections, subscription_payments
FROM codiq_app;
-- Except the columns that name a customer, which are emptied when he is forgotten (ق-405, ق-420). The
-- trigger on each table takes NULL there and nothing else.
GRANT UPDATE (recipient_phone, message_body) ON TABLE order_whatsapp_sends TO codiq_app;
GRANT UPDATE (phone_normalized) ON TABLE customer_reliability_lookups TO codiq_app;
GRANT UPDATE (note) ON TABLE order_status_events TO codiq_app;
GRANT UPDATE (entity_label, entity_secondary, metadata) ON TABLE store_audit_events TO codiq_app;

-- A TIME LIMIT ON EVERYTHING. One slow statement, one lock nobody releases or one forgotten
-- transaction would otherwise hold every other request behind it. On the role, so that it reaches
-- every connection the pooler opens, whatever the address says.
ALTER ROLE codiq_app SET statement_timeout = '30s';
ALTER ROLE codiq_app SET lock_timeout = '10s';
ALTER ROLE codiq_app SET idle_in_transaction_session_timeout = '60s';

-- Marketplace M12: the `vector` type (pgvector) is created by the migration, run as the
-- database owner; codiq_app only reads and writes product_image_embeddings like any table.
