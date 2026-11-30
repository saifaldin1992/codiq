-- ق-254 / ADR-007 — where each store's data lives, recorded in the control plane.
--
-- Phase A of the store-separation architecture: the REGISTRY and nothing more. Every store runs
-- in the one shared cell today; this makes «which environment serves this store» a row the
-- platform reads, instead of an assumption the code makes. Moving a store is a later, explicit,
-- separately-built operation (ADR-007 §6) — nothing here moves anything.
--
-- A connection string is a secret and never enters the database: a dedicated cell names the
-- ENVIRONMENT VARIABLE that holds it (CODIQ_CELL_<NAME>_URL), set where the platform is deployed.

CREATE TABLE data_cells (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  code           text        NOT NULL UNIQUE,
  kind           text        NOT NULL,
  status         text        NOT NULL DEFAULT 'active',
  connection_env text,
  region         text,
  note           text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT data_cells_code CHECK (code ~ '^[a-z][a-z0-9-]{1,39}$'),
  CONSTRAINT data_cells_kind CHECK (kind IN ('shared', 'dedicated')),
  CONSTRAINT data_cells_status CHECK (status IN ('provisioning', 'active', 'draining', 'retired')),
  CONSTRAINT data_cells_connection_env CHECK (
    connection_env IS NULL OR connection_env ~ '^CODIQ_CELL_[A-Z0-9_]+_URL$'
  ),
  -- the shared cell is the platform's own database; a dedicated one must say where its own is
  CONSTRAINT data_cells_dedicated_has_connection CHECK (
    (kind = 'shared' AND connection_env IS NULL) OR (kind = 'dedicated' AND connection_env IS NOT NULL)
  )
);
-- exactly one shared cell
CREATE UNIQUE INDEX data_cells_one_shared ON data_cells (kind) WHERE kind = 'shared';

INSERT INTO data_cells (code, kind, status, note)
VALUES ('shared', 'shared', 'active', 'البيئة المشتركة: قاعدة المنصّة نفسها');

CREATE TABLE store_placements (
  store_id   uuid        PRIMARY KEY REFERENCES stores (id) ON DELETE CASCADE,
  -- RESTRICT: a cell that still serves a store cannot disappear from under it
  cell_id    uuid        NOT NULL REFERENCES data_cells (id) ON DELETE RESTRICT,
  -- serving: reads and writes · read_only: a move is copying it, writes wait (ADR-007 §6)
  state      text        NOT NULL DEFAULT 'serving',
  placed_at  timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_placements_state CHECK (state IN ('serving', 'read_only'))
);
CREATE INDEX store_placements_cell_idx ON store_placements (cell_id);

-- Every store that exists is placed …
INSERT INTO store_placements (store_id, cell_id)
SELECT s.id, c.id FROM stores s CROSS JOIN data_cells c WHERE c.kind = 'shared';

-- … and every store created from now on is placed in the shared cell by the database itself, so
-- no code path that creates a store (registration, the owner's manual form, a seed) can forget.
CREATE FUNCTION codiq_place_new_store() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO store_placements (store_id, cell_id)
  SELECT NEW.id, c.id FROM data_cells c WHERE c.kind = 'shared'
  ON CONFLICT (store_id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER stores_place_in_shared_cell
AFTER INSERT ON stores FOR EACH ROW EXECUTE FUNCTION codiq_place_new_store();
