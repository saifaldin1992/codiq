SET lock_timeout = '5s';
-- ق-533: a stock movement made by a person says whose it is. NULL: a sale, or a movement written
-- before this. Two nullable columns with no default rewrite nothing on a live table.
ALTER TABLE inventory_movements
  ADD COLUMN actor_kind TEXT,
  ADD COLUMN actor_id UUID;
ALTER TABLE inventory_movements
  ADD CONSTRAINT inventory_movements_actor CHECK (
    (actor_kind IS NULL AND actor_id IS NULL)
    OR (actor_kind IN ('merchant', 'staff') AND actor_id IS NOT NULL)
  ) NOT VALID;
ALTER TABLE inventory_movements VALIDATE CONSTRAINT inventory_movements_actor;
