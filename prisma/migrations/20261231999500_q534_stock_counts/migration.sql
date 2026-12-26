SET lock_timeout = '5s';
-- ق-534: a count of what is on the shelf. Its lines are written when it starts, so it can be left
-- and finished another day or from another device. A line keeps what Codiq held at the moment it was
-- counted: what is sold later is not a difference.
CREATE TABLE stock_counts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id      uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  category_id   uuid REFERENCES product_categories(id) ON DELETE SET NULL,
  category_name text,
  status        text NOT NULL DEFAULT 'open',
  started_at    timestamptz(3) NOT NULL DEFAULT now(),
  ended_at      timestamptz(3),
  CONSTRAINT stock_counts_status CHECK (status IN ('open', 'done', 'cancelled')),
  CONSTRAINT stock_counts_ended CHECK ((status = 'open') = (ended_at IS NULL))
);
CREATE UNIQUE INDEX stock_counts_one_open_idx ON stock_counts (store_id) WHERE status = 'open';
CREATE INDEX stock_counts_store_started_idx ON stock_counts (store_id, started_at DESC);
CREATE INDEX stock_counts_category_idx ON stock_counts (category_id);
CREATE TABLE stock_count_lines (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  count_id   uuid NOT NULL REFERENCES stock_counts(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  place      integer NOT NULL,
  counted    integer CHECK (counted >= 0),
  on_shelf   integer CHECK (on_shelf >= 0),
  reason     text NOT NULL DEFAULT 'unknown',
  corrected  boolean NOT NULL DEFAULT false,
  CONSTRAINT stock_count_lines_variant_uq UNIQUE (count_id, variant_id),
  CONSTRAINT stock_count_lines_place_uq UNIQUE (count_id, place),
  CONSTRAINT stock_count_lines_both CHECK ((counted IS NULL) = (on_shelf IS NULL)),
  CONSTRAINT stock_count_lines_reason CHECK (reason IN ('unknown', 'damaged', 'lost', 'entry'))
);
CREATE INDEX stock_count_lines_variant_idx ON stock_count_lines (variant_id);
