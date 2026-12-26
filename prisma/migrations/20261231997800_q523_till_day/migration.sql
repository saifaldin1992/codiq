SET lock_timeout = '5s';
-- ق-523: the till's day. A close is one report: what the drawer opened with, what was sold, given
-- back and taken out of it, and what was counted. Each sale and return belongs to the close that
-- took it in; until then it is in the open day. The till mints close_id, so a close sent twice is
-- one close.
CREATE TABLE pos_day_closes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  close_id uuid NOT NULL,
  device_id uuid NOT NULL,
  opened_at timestamptz(6) NOT NULL,
  opening_iqd bigint NOT NULL,
  sales_count integer NOT NULL DEFAULT 0,
  sales_iqd bigint NOT NULL DEFAULT 0,
  returns_count integer NOT NULL DEFAULT 0,
  refunds_iqd bigint NOT NULL DEFAULT 0,
  taken_iqd bigint NOT NULL,
  counted_iqd bigint NOT NULL,
  pieces_sold integer NOT NULL DEFAULT 0,
  pieces_short integer NOT NULL DEFAULT 0,
  pieces_back integer NOT NULL DEFAULT 0,
  reason text NULL,
  actor_kind text NOT NULL,
  actor_id uuid NOT NULL,
  closed_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT pos_day_closes_key_unique UNIQUE (store_id, close_id),
  CONSTRAINT pos_day_closes_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT pos_day_closes_device_store_fk
    FOREIGN KEY (device_id, store_id) REFERENCES pos_devices(id, store_id) ON DELETE RESTRICT,
  CONSTRAINT pos_day_closes_money_not_negative
    CHECK (opening_iqd >= 0 AND taken_iqd >= 0 AND counted_iqd >= 0),
  CONSTRAINT pos_day_closes_difference_has_reason
    CHECK (counted_iqd = opening_iqd + sales_iqd - refunds_iqd - taken_iqd OR reason IS NOT NULL)
);
CREATE INDEX pos_day_closes_store_idx ON pos_day_closes (store_id, closed_at DESC, id DESC);
CREATE INDEX pos_day_closes_device_idx ON pos_day_closes (store_id, device_id, closed_at DESC);

-- What was sold before closing existed is in no day.
ALTER TABLE pos_devices ADD COLUMN day_since timestamptz(6) NOT NULL DEFAULT now();
ALTER TABLE pos_tickets ADD COLUMN day_close_id uuid NULL;
ALTER TABLE pos_returns ADD COLUMN day_close_id uuid NULL;
-- What a return really put on the shelf: a piece sold beyond the stock gives nothing back.
ALTER TABLE pos_returns ADD COLUMN shelved_qty integer NOT NULL DEFAULT 0;
ALTER TABLE pos_tickets ADD CONSTRAINT pos_tickets_day_close_store_fk
  FOREIGN KEY (day_close_id, store_id) REFERENCES pos_day_closes(id, store_id);
ALTER TABLE pos_returns ADD CONSTRAINT pos_returns_day_close_store_fk
  FOREIGN KEY (day_close_id, store_id) REFERENCES pos_day_closes(id, store_id);
CREATE INDEX pos_tickets_day_idx ON pos_tickets (store_id, device_id, day_close_id, created_at);
CREATE INDEX pos_returns_day_idx ON pos_returns (store_id, device_id, day_close_id, created_at);
