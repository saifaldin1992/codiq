-- Ideas study ل-6 (ق-289) — identity verification is the condition for staying in the market.
--
-- It is NOT the «موثّق» badge (MD-6, verified_at): that one is earned by performance and granted
-- by the owner's judgement. This one says the platform has seen who runs the store.
--
-- A listed store has 30 days (identity_due_at) to be verified; past them, a worker pass hides it
-- from the market only (its own site keeps working) and marks market_hidden_unverified, so the
-- verification that comes later brings it back by itself.
--
-- The documents are SEEN AND DELETED (ق-289): the uploaded image and the number live only while
-- the request waits; the owner's decision deletes both, and what stays is the trace — which kind
-- of document, who decided, when.

ALTER TABLE stores
  ADD COLUMN identity_verified_at timestamptz(3) NULL,
  ADD COLUMN identity_verified_by_owner_id uuid NULL REFERENCES platform_owners(id) ON DELETE RESTRICT,
  ADD COLUMN identity_document_kind text NULL,
  ADD COLUMN identity_due_at timestamptz(6) NULL,
  ADD COLUMN market_hidden_unverified boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT stores_identity_verified_whole CHECK (
    (identity_verified_at IS NULL) = (identity_document_kind IS NULL)
  ),
  ADD CONSTRAINT stores_identity_document_kind_known CHECK (
    identity_document_kind IS NULL
    OR identity_document_kind IN ('national_id', 'business_certificate', 'commercial_register')
  );

-- The stores already in the market start their 30 days now, not on the day they were listed;
-- a store listed later starts them at its first listing (moderation.service.ts).
UPDATE stores
   SET identity_due_at = now() + interval '30 days'
 WHERE market_status = 'listed' AND identity_due_at IS NULL;

CREATE INDEX stores_identity_due_idx ON stores (identity_due_at)
  WHERE market_status = 'listed' AND identity_verified_at IS NULL;

-- The owner's «موثّقة» tab pages by (identity_verified_at, id), newest first (queue.ts).
CREATE INDEX stores_identity_verified_id_idx ON stores (identity_verified_at, id)
  WHERE identity_verified_at IS NOT NULL;

CREATE TABLE store_identity_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  document_kind text NOT NULL,
  -- held only while pending; the decision clears both
  document_number text NULL,
  object_key text NULL UNIQUE,
  content_type text NULL,
  status text NOT NULL DEFAULT 'pending',
  decision_note text NULL,
  decided_at timestamptz(6) NULL,
  decided_by_owner_id uuid NULL REFERENCES platform_owners(id) ON DELETE RESTRICT,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT store_identity_requests_kind_known CHECK (
    document_kind IN ('national_id', 'business_certificate', 'commercial_register')
  ),
  CONSTRAINT store_identity_requests_status_known CHECK (
    status IN ('pending', 'approved', 'rejected')
  ),
  CONSTRAINT store_identity_requests_number_shape CHECK (
    document_number IS NULL OR char_length(document_number) BETWEEN 4 AND 40
  ),
  CONSTRAINT store_identity_requests_note_size CHECK (char_length(decision_note) <= 500),
  -- pending holds the document; decided holds who and when, and no document at all
  CONSTRAINT store_identity_requests_pending_shape CHECK (
    (status = 'pending' AND object_key IS NOT NULL AND content_type IS NOT NULL
       AND decided_at IS NULL AND decided_by_owner_id IS NULL)
    OR (status <> 'pending' AND object_key IS NULL AND content_type IS NULL
       AND document_number IS NULL AND decided_at IS NOT NULL AND decided_by_owner_id IS NOT NULL)
  )
);
-- one waiting request per store
CREATE UNIQUE INDEX store_identity_requests_one_pending
  ON store_identity_requests (store_id) WHERE status = 'pending';
CREATE INDEX store_identity_requests_queue_idx ON store_identity_requests (status, created_at, id);
CREATE INDEX store_identity_requests_store_idx ON store_identity_requests (store_id, created_at DESC);
