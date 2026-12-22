-- ق-401 — a record of what happened is written once.
--
-- The money ledger, the audit logs and the order's history already refuse UPDATE and DELETE. Six
-- younger records were only never edited by habit; they follow the same rule now, through one
-- function. A column named as an argument is a LINK, not a fact: the foreign key may empty it when
-- its parent is purged (the movement keeps the product's name and SKU), and nothing else may.
CREATE FUNCTION codiq_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  link text;
  was jsonb;
  becomes jsonb;
BEGIN
  IF TG_OP = 'UPDATE' AND TG_NARGS > 0 THEN
    was := to_jsonb(OLD);
    becomes := to_jsonb(NEW);
    FOREACH link IN ARRAY TG_ARGV LOOP
      IF becomes -> link = 'null'::jsonb OR becomes -> link = was -> link THEN
        was := was - link;
        becomes := becomes - link;
      END IF;
    END LOOP;
    IF was = becomes THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'CODIQ_APPEND_ONLY: % rows are written once', TG_TABLE_NAME
    USING ERRCODE = '23514';
END $$;

CREATE TRIGGER inventory_movements_append_only BEFORE UPDATE OR DELETE ON "inventory_movements"
  FOR EACH ROW EXECUTE FUNCTION codiq_append_only('product_id', 'variant_id');
CREATE TRIGGER shopper_points_entries_append_only
  BEFORE UPDATE OR DELETE ON "shopper_points_entries"
  FOR EACH ROW EXECUTE FUNCTION codiq_append_only('coupon_id');
CREATE TRIGGER market_payment_events_append_only BEFORE UPDATE OR DELETE ON "market_payment_events"
  FOR EACH ROW EXECUTE FUNCTION codiq_append_only();
CREATE TRIGGER merchant_team_events_append_only BEFORE UPDATE OR DELETE ON "merchant_team_events"
  FOR EACH ROW EXECUTE FUNCTION codiq_append_only();
CREATE TRIGGER customer_reliability_lookups_append_only
  BEFORE UPDATE OR DELETE ON "customer_reliability_lookups"
  FOR EACH ROW EXECUTE FUNCTION codiq_append_only();
CREATE TRIGGER order_whatsapp_sends_append_only BEFORE UPDATE OR DELETE ON "order_whatsapp_sends"
  FOR EACH ROW EXECUTE FUNCTION codiq_append_only();

-- The foreign keys said CASCADE — «delete the parent and these go with it» — while the trigger on
-- the same rows refused the delete. One answer now: a parent with a record is not deleted.
-- (store_audit_events keeps its own exemption, written into its trigger on purpose.)
ALTER TABLE "inventory_movements" DROP CONSTRAINT "inventory_movements_store_id_fkey",
  ADD CONSTRAINT "inventory_movements_store_id_fkey" FOREIGN KEY ("store_id")
    REFERENCES "stores" ("id") ON DELETE RESTRICT;
ALTER TABLE "shopper_points_entries" DROP CONSTRAINT "shopper_points_entries_shopper_id_fkey",
  ADD CONSTRAINT "shopper_points_entries_shopper_id_fkey" FOREIGN KEY ("shopper_id")
    REFERENCES "shoppers" ("id") ON DELETE RESTRICT;
ALTER TABLE "market_payment_events" DROP CONSTRAINT "market_payment_events_payment_id_fkey",
  ADD CONSTRAINT "market_payment_events_payment_id_fkey" FOREIGN KEY ("payment_id")
    REFERENCES "market_payments" ("id") ON DELETE RESTRICT;
ALTER TABLE "customer_reliability_lookups"
  DROP CONSTRAINT "customer_reliability_lookups_store_id_fkey",
  ADD CONSTRAINT "customer_reliability_lookups_store_id_fkey" FOREIGN KEY ("store_id")
    REFERENCES "stores" ("id") ON DELETE RESTRICT;
ALTER TABLE "order_whatsapp_sends" DROP CONSTRAINT "order_whatsapp_sends_store_id_fkey",
  ADD CONSTRAINT "order_whatsapp_sends_store_id_fkey" FOREIGN KEY ("store_id")
    REFERENCES "stores" ("id") ON DELETE RESTRICT;
ALTER TABLE "order_whatsapp_sends" DROP CONSTRAINT "order_whatsapp_sends_order_fk",
  ADD CONSTRAINT "order_whatsapp_sends_order_fk" FOREIGN KEY ("order_id", "store_id")
    REFERENCES "store_orders" ("id", "store_id") ON DELETE RESTRICT;
ALTER TABLE "incident_updates" DROP CONSTRAINT "incident_updates_incident_id_fkey",
  ADD CONSTRAINT "incident_updates_incident_id_fkey" FOREIGN KEY ("incident_id")
    REFERENCES "incidents" ("id") ON DELETE RESTRICT;
ALTER TABLE "loyalty_entries" DROP CONSTRAINT "loyalty_entries_store_id_fkey",
  ADD CONSTRAINT "loyalty_entries_store_id_fkey" FOREIGN KEY ("store_id")
    REFERENCES "stores" ("id") ON DELETE RESTRICT;
ALTER TABLE "loyalty_entries" DROP CONSTRAINT "loyalty_entries_customer_fk",
  ADD CONSTRAINT "loyalty_entries_customer_fk" FOREIGN KEY ("customer_id", "store_id")
    REFERENCES "customers" ("id", "store_id") ON DELETE RESTRICT;
ALTER TABLE "loyalty_entries" DROP CONSTRAINT "loyalty_entries_order_fk",
  ADD CONSTRAINT "loyalty_entries_order_fk" FOREIGN KEY ("order_id", "store_id")
    REFERENCES "store_orders" ("id", "store_id") ON DELETE RESTRICT;
ALTER TABLE "order_status_events" DROP CONSTRAINT "order_status_events_store_id_fkey",
  ADD CONSTRAINT "order_status_events_store_id_fkey" FOREIGN KEY ("store_id")
    REFERENCES "stores" ("id") ON DELETE RESTRICT;
ALTER TABLE "order_status_events" DROP CONSTRAINT "order_status_events_order_id_fkey",
  ADD CONSTRAINT "order_status_events_order_id_fkey" FOREIGN KEY ("order_id")
    REFERENCES "store_orders" ("id") ON DELETE RESTRICT;
