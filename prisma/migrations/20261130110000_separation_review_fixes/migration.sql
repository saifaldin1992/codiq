-- ق-256 — the review of the separation foundation (ق-254, ق-255): four faults that would surface
-- during the first real move, and two smaller ones, fixed before anything is moved.

-- 1. The split check fired on EVERY update, so setting a separated merchant's still-shared store
--    `read_only` (step 3 of a move) was refused: the move the ADR prescribes could not start.
--    It now fires only when the cell changes.
-- 2. A move raced a listing request: the store row was locked only when it was already
--    pending/listed, so «place it in a dedicated cell» and «queue it for the market» could both
--    commit. The store row is locked first, so the listing guard sees the move.
-- 3. A store could be placed in a cell that is not ready (provisioning) or no longer exists in
--    practice (draining, retired). Only an ACTIVE cell takes a store.
CREATE OR REPLACE FUNCTION codiq_guard_store_placement() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  home uuid;
  moved boolean := TG_OP = 'INSERT' OR NEW.cell_id IS DISTINCT FROM OLD.cell_id;
BEGIN
  PERFORM 1 FROM stores WHERE id = NEW.store_id FOR UPDATE;
  IF NOT moved THEN
    RETURN NEW;
  END IF;
  IF (SELECT status FROM data_cells WHERE id = NEW.cell_id) <> 'active' THEN
    RAISE EXCEPTION 'CODIQ_CELL_NOT_ACTIVE: a store is placed only in an active environment';
  END IF;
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
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 4. A separated merchant's home cell could be changed with his stores left behind — the very
--    split ق-255 forbids. Re-homing is now: remove the row, move the stores, write the new row.
--    And the home must be an active dedicated cell.
CREATE OR REPLACE FUNCTION codiq_guard_merchant_placement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT kind FROM data_cells WHERE id = NEW.cell_id) <> 'dedicated' THEN
    RAISE EXCEPTION 'CODIQ_MERCHANT_PLACEMENT_SHARED: a merchant row names a dedicated cell; the shared cell is the absence of one';
  END IF;
  IF (SELECT status FROM data_cells WHERE id = NEW.cell_id) <> 'active' THEN
    RAISE EXCEPTION 'CODIQ_CELL_NOT_ACTIVE: a merchant is homed only in an active environment';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.cell_id IS DISTINCT FROM OLD.cell_id AND EXISTS (
    SELECT 1 FROM store_placements p JOIN stores s ON s.id = p.store_id
     WHERE s.merchant_id = NEW.merchant_id AND p.cell_id <> NEW.cell_id
  ) THEN
    RAISE EXCEPTION 'CODIQ_MERCHANT_CELL_SPLIT: his stores are not in the new cell; remove the row, move them, then write it again';
  END IF;
  RETURN NEW;
END;
$$;

-- 5. `updated_at` never moved, so «when did this store last move or change state» read the
--    migration date. The placement guard stamps it (above); the cells get their own.
CREATE FUNCTION codiq_touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER data_cells_touch BEFORE UPDATE ON data_cells
FOR EACH ROW EXECUTE FUNCTION codiq_touch_updated_at();
