-- ق-323 (ت-9): a store's API keys. The secret is shown once and kept only as its SHA-256:
-- a 256-bit random key needs no slow hash, and a leaked table opens no store.
CREATE TABLE store_api_keys (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id      uuid        NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name          text        NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  -- the first characters of the key, shown in the list so he can tell his keys apart
  prefix        text        NOT NULL CHECK (char_length(prefix) = 12),
  secret_hash   text        NOT NULL UNIQUE CHECK (secret_hash ~ '^[0-9a-f]{64}$'),
  created_by    uuid        NOT NULL,
  last_used_at  timestamptz,
  revoked_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX store_api_keys_store_idx ON store_api_keys (store_id, created_at DESC);
