-- ق-426 — a code a store sells is sealed at rest, and is handed over once.
--
-- rollback: the released code keeps running. It hands content over as before; it cannot add a code
-- in the clear, and codes are not on sale (`digital.codes_enabled` is closed).

-- The sealed text is longer than the code, and different every time: the fingerprint is what says
-- «this product has it already». Rows written before this are sealed by `pnpm secrets:encrypt`,
-- which `phase1:db:migrate` runs right after the migrations; the checks hold for every write.
ALTER TABLE digital_codes ADD COLUMN code_key TEXT;
ALTER TABLE digital_codes DROP CONSTRAINT digital_codes_code_check;
ALTER TABLE digital_codes ADD CONSTRAINT digital_codes_sealed
  CHECK (code LIKE 'codiq1.%' AND code_key IS NOT NULL) NOT VALID;
ALTER TABLE digital_codes DROP CONSTRAINT digital_codes_unique;
CREATE UNIQUE INDEX digital_codes_key_unique ON digital_codes (product_id, code_key);

-- One hand-over per unit of the line, and per code.
ALTER TABLE digital_deliveries ADD COLUMN unit INTEGER;
ALTER TABLE digital_deliveries ADD COLUMN code_id UUID
  REFERENCES digital_codes (id) ON DELETE SET NULL ON UPDATE CASCADE;
UPDATE digital_deliveries d SET unit = n.unit
  FROM (SELECT id, (row_number() OVER (PARTITION BY order_item_id ORDER BY created_at, id))::int AS unit
          FROM digital_deliveries) n
 WHERE n.id = d.id;
UPDATE digital_deliveries d SET code_id = c.id
  FROM digital_codes c JOIN order_items i ON i.order_id = c.order_id AND i.product_id = c.product_id
 WHERE d.kind = 'code' AND d.order_item_id = i.id AND d.payload = c.code
   AND NOT EXISTS (SELECT 1 FROM digital_deliveries o
                    WHERE o.kind = 'code' AND o.id < d.id AND o.order_id = d.order_id
                      AND o.payload = d.payload);
ALTER TABLE digital_deliveries ADD CONSTRAINT digital_deliveries_unit CHECK (unit >= 1);
ALTER TABLE digital_deliveries ADD CONSTRAINT digital_deliveries_sealed
  CHECK (kind <> 'code' OR payload LIKE 'codiq1.%') NOT VALID;
CREATE UNIQUE INDEX digital_deliveries_unit_once ON digital_deliveries (order_item_id, unit);
CREATE UNIQUE INDEX digital_deliveries_code_once ON digital_deliveries (code_id);
CREATE TRIGGER digital_deliveries_code_store_match
  BEFORE INSERT OR UPDATE OF store_id, code_id ON digital_deliveries
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('digital_codes', 'code_id');
