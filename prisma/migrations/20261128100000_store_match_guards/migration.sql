-- Review batch 11: a row of one store never points at another store's row.
--
-- A foreign key from a tenant table to another store-owned table checks that the parent EXISTS,
-- not that it is the same store's: `ledger_entries.order_id -> store_orders(id)` took any order.
-- Five keys already had a guard trigger (products -> category, images, inventory movements and
-- variants -> product, order events -> order); these fifteen had none. Tried before this
-- migration: an inventory movement naming another store's variant, and a notification naming
-- another store's order, were both accepted.
--
-- One function, told the parent table and the column by the trigger's arguments, the pattern
-- of the older guards: a BEFORE trigger, so it runs before the key and any unique check. A row
-- without a store (a platform notification) or without the reference claims nothing.
--
-- No existing row disagrees (checked by the test against the test database); the triggers bind
-- new writes only, so a production row that disagreed would not block the deploy.
--
-- Guarded by phase1-backend/tests/fk-store.integration.mjs.

CREATE OR REPLACE FUNCTION codiq_guard_store_match() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  parent_table text := TG_ARGV[0];
  child_column text := TG_ARGV[1];
  reference uuid := (to_jsonb(NEW) ->> child_column)::uuid;
  parent_store uuid;
BEGIN
  IF reference IS NULL OR NEW.store_id IS NULL THEN
    RETURN NEW;
  END IF;
  EXECUTE format('SELECT store_id FROM %I WHERE id = $1', parent_table)
    INTO parent_store USING reference;
  IF parent_store IS NOT NULL AND parent_store <> NEW.store_id THEN
    RAISE EXCEPTION 'CODIQ_STORE_MISMATCH: %.% names a % row of another store',
      TG_TABLE_NAME, child_column, parent_table
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER checkout_tokens_order_store_match
  BEFORE INSERT OR UPDATE OF store_id, order_id ON checkout_tokens
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_orders', 'order_id');

CREATE TRIGGER coupons_deleted_event_store_match
  BEFORE INSERT OR UPDATE OF store_id, deleted_event_id ON coupons
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_audit_events', 'deleted_event_id');

CREATE TRIGGER inventory_movements_variant_store_match
  BEFORE INSERT OR UPDATE OF store_id, variant_id ON inventory_movements
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('product_variants', 'variant_id');

CREATE TRIGGER ledger_entries_order_store_match
  BEFORE INSERT OR UPDATE OF store_id, order_id ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_orders', 'order_id');

CREATE TRIGGER market_payments_order_store_match
  BEFORE INSERT OR UPDATE OF store_id, order_id ON market_payments
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_orders', 'order_id');

CREATE TRIGGER notification_complaints_outbox_store_match
  BEFORE INSERT OR UPDATE OF store_id, outbox_id ON notification_complaints
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('notification_outbox', 'outbox_id');

CREATE TRIGGER notification_outbox_cart_store_match
  BEFORE INSERT OR UPDATE OF store_id, cart_id ON notification_outbox
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('shopping_carts', 'cart_id');

CREATE TRIGGER notification_outbox_order_store_match
  BEFORE INSERT OR UPDATE OF store_id, order_id ON notification_outbox
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_orders', 'order_id');

CREATE TRIGGER notification_outbox_product_store_match
  BEFORE INSERT OR UPDATE OF store_id, product_id ON notification_outbox
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('products', 'product_id');

CREATE TRIGGER product_categories_deleted_event_store_match
  BEFORE INSERT OR UPDATE OF store_id, deleted_event_id ON product_categories
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_audit_events', 'deleted_event_id');

CREATE TRIGGER product_image_embeddings_image_store_match
  BEFORE INSERT OR UPDATE OF store_id, image_id ON product_image_embeddings
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('product_images', 'image_id');

CREATE TRIGGER product_image_embeddings_product_store_match
  BEFORE INSERT OR UPDATE OF store_id, product_id ON product_image_embeddings
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('products', 'product_id');

CREATE TRIGGER product_variants_deleted_event_store_match
  BEFORE INSERT OR UPDATE OF store_id, deleted_event_id ON product_variants
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_audit_events', 'deleted_event_id');

CREATE TRIGGER products_deleted_event_store_match
  BEFORE INSERT OR UPDATE OF store_id, deleted_event_id ON products
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_audit_events', 'deleted_event_id');

CREATE TRIGGER store_staff_memberships_deleted_event_store_match
  BEFORE INSERT OR UPDATE OF store_id, deleted_event_id ON store_staff_memberships
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_audit_events', 'deleted_event_id');
