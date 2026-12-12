-- Ideas study ج-2 — what a variant costs the merchant, and the cost of every line sold.
--
-- The cost lives in ITS OWN TABLE, not as a column of product_variants: every catalog payload,
-- storefront query, CSV export and market listing reads product_variants, and a cost column there
-- is one careless `select` away from being shown to shoppers. Here only the costs endpoints and
-- the profit report ever read it.
CREATE TABLE variant_costs (
  variant_id uuid PRIMARY KEY,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  cost_iqd integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT variant_costs_amount_ck CHECK (cost_iqd >= 0 AND cost_iqd <= 1000000000),
  CONSTRAINT variant_costs_variant_store_fk FOREIGN KEY (variant_id, store_id)
    REFERENCES product_variants(id, store_id) ON DELETE CASCADE
);
CREATE INDEX variant_costs_store_idx ON variant_costs(store_id);

-- The cost AT THE TIME OF SALE. A cost edited next month must not rewrite last month's profit,
-- so each line keeps its own copy. NULL = the merchant had not entered a cost then.
ALTER TABLE order_items ADD COLUMN unit_cost_iqd integer;
ALTER TABLE order_items ADD CONSTRAINT order_items_unit_cost_ck
  CHECK (unit_cost_iqd IS NULL OR unit_cost_iqd >= 0);

-- Filled by the database on insert, so every path that writes a line (storefront, market, POS,
-- any future one) snapshots the cost the same way and none of them has to remember to.
CREATE FUNCTION order_items_snapshot_cost() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.unit_cost_iqd IS NULL AND NEW.variant_id IS NOT NULL THEN
    SELECT cost_iqd INTO NEW.unit_cost_iqd FROM variant_costs WHERE variant_id = NEW.variant_id;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER order_items_snapshot_cost
  BEFORE INSERT ON order_items
  FOR EACH ROW EXECUTE FUNCTION order_items_snapshot_cost();
