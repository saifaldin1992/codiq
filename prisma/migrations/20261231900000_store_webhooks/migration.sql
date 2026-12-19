-- ق-331 (24-د): a store's webhooks — the platform tells the merchant's own system that an order
-- was placed or moved, signed with a secret only the two of them know.
CREATE TABLE store_webhooks (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id         uuid        NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  url              text        NOT NULL CHECK (url LIKE 'https://%' AND char_length(url) <= 500),
  -- the signing secret, sealed by secret-box (purpose webhook-signing-secret)
  secret_sealed    text        NOT NULL,
  events           text[]      NOT NULL CHECK (cardinality(events) BETWEEN 1 AND 10),
  created_by       uuid        NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  -- stopped after a delivery failed every attempt; the merchant turns it back on
  disabled_at      timestamptz,
  last_success_at  timestamptz
);
CREATE INDEX store_webhooks_store_idx ON store_webhooks (store_id, created_at DESC);

-- One row per event per endpoint. event_id is the same for every endpoint the event went to, so
-- a receiver that saw it once can ignore the repeat (retries carry the same id).
CREATE TABLE store_webhook_deliveries (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id       uuid        NOT NULL REFERENCES store_webhooks(id) ON DELETE CASCADE,
  event_id         uuid        NOT NULL,
  event            text        NOT NULL,
  payload          jsonb       NOT NULL,
  status           text        NOT NULL DEFAULT 'pending'
                               CHECK (status IN ('pending', 'delivered', 'failed')),
  attempts         integer     NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at  timestamptz NOT NULL DEFAULT now(),
  last_status      integer,
  last_error       text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  delivered_at     timestamptz,
  UNIQUE (webhook_id, event_id)
);
CREATE INDEX store_webhook_deliveries_webhook_idx
  ON store_webhook_deliveries (webhook_id, created_at DESC);
CREATE INDEX store_webhook_deliveries_due_idx
  ON store_webhook_deliveries (next_attempt_at) WHERE status = 'pending';
