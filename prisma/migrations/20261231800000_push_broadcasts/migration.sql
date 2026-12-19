-- ق-322 (third slice): a store's message to the phones of its followers.
-- The store writes the body only; the title is the store's name and the link its market page,
-- so a broadcast can never pass for the platform or for another store.
CREATE TABLE store_push_broadcasts (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id    uuid        NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  body        text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 120),
  created_by  uuid        NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  -- claimed by the one process that sends it (NULL → now in one UPDATE)
  started_at  timestamptz,
  finished_at timestamptz,
  -- followers who said yes to offers, and how many of them it reached
  audience    integer     NOT NULL DEFAULT 0 CHECK (audience >= 0),
  reached     integer     NOT NULL DEFAULT 0 CHECK (reached >= 0)
);
CREATE INDEX store_push_broadcasts_store_idx ON store_push_broadcasts (store_id, created_at DESC);
CREATE INDEX store_push_broadcasts_pending_idx ON store_push_broadcasts (created_at)
  WHERE started_at IS NULL;

-- Every offer push a shopper is sent, from any store or from an hour's deal: the weekly cap
-- (three) is counted here. Order updates and a store's replies are not offers and never count.
CREATE TABLE shopper_marketing_pushes (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  shopper_id  uuid        NOT NULL REFERENCES shoppers(id) ON DELETE CASCADE,
  source      text        NOT NULL CHECK (source IN ('broadcast', 'deal')),
  sent_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX shopper_marketing_pushes_shopper_idx ON shopper_marketing_pushes (shopper_id, sent_at DESC);
