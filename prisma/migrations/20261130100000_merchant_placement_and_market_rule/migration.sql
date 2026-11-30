-- ق-255 / ADR-007 — the owner's two answers, held by the database.
--
-- 1. THE UNIT OF SEPARATION IS THE MERCHANT, with all his stores (a single store stays
--    possible). A separated merchant has a home cell; a store he creates later is born there, and
--    none of his stores may be placed anywhere else — his settlement, which sums his stores, then
--    never spans two databases.
-- 2. A SEPARATED STORE LEAVES Codiq MARKET. The moment a store is placed in a dedicated cell it is
--    delisted, and it cannot be listed (or ask to be) while it lives there. The market therefore
--    reads the shared cell alone, and needs no copy of a separated store's data.

CREATE TABLE merchant_placements (
  merchant_id uuid        PRIMARY KEY REFERENCES merchants (id) ON DELETE CASCADE,
  cell_id     uuid        NOT NULL REFERENCES data_cells (id) ON DELETE RESTRICT,
  placed_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX merchant_placements_cell_idx ON merchant_placements (cell_id);

-- A merchant in the shared cell has no row: only a separation writes one, and only to a dedicated cell.
CREATE FUNCTION codiq_guard_merchant_placement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT kind FROM data_cells WHERE id = NEW.cell_id) <> 'dedicated' THEN
    RAISE EXCEPTION 'CODIQ_MERCHANT_PLACEMENT_SHARED: a merchant row names a dedicated cell; the shared cell is the absence of one';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER merchant_placements_dedicated_only
BEFORE INSERT OR UPDATE ON merchant_placements FOR EACH ROW EXECUTE FUNCTION codiq_guard_merchant_placement();

-- A new store is born in its merchant's home cell, else the shared one.
CREATE OR REPLACE FUNCTION codiq_place_new_store() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO store_placements (store_id, cell_id)
  VALUES (
    NEW.id,
    COALESCE(
      (SELECT cell_id FROM merchant_placements WHERE merchant_id = NEW.merchant_id),
      (SELECT id FROM data_cells WHERE kind = 'shared')
    )
  )
  ON CONFLICT (store_id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- A separated merchant's stores stay in his cell; a store entering a dedicated cell leaves the market.
CREATE FUNCTION codiq_guard_store_placement() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  home uuid;
BEGIN
  SELECT mp.cell_id INTO home
    FROM stores s JOIN merchant_placements mp ON mp.merchant_id = s.merchant_id
   WHERE s.id = NEW.store_id;
  IF home IS NOT NULL AND NEW.cell_id <> home THEN
    RAISE EXCEPTION 'CODIQ_MERCHANT_CELL_SPLIT: this merchant is separated; all his stores live in his cell';
  END IF;
  IF (SELECT kind FROM data_cells WHERE id = NEW.cell_id) = 'dedicated' THEN
    UPDATE stores
       SET market_status = 'delisted', market_status_at = now(),
           market_status_note = 'نُقل المتجر إلى بيئة مستقلّة'
     WHERE id = NEW.store_id AND market_status IN ('pending', 'listed');
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER store_placements_guard
BEFORE INSERT OR UPDATE ON store_placements FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_placement();

-- …and is never listed, nor queued for listing, while it lives there.
CREATE FUNCTION codiq_guard_separated_listing() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.market_status IN ('pending', 'listed') AND EXISTS (
    SELECT 1 FROM store_placements p JOIN data_cells c ON c.id = p.cell_id
     WHERE p.store_id = NEW.id AND c.kind = 'dedicated'
  ) THEN
    RAISE EXCEPTION 'CODIQ_STORE_SEPARATED: a store in a dedicated environment is not part of Codiq market';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER stores_separated_not_listed
BEFORE UPDATE OF market_status ON stores FOR EACH ROW EXECUTE FUNCTION codiq_guard_separated_listing();
