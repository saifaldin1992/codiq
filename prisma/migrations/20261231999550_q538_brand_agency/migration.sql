-- ق-538 — «وكيل معتمد»: the paper that says a store is the agent of ONE brand, seen by the
-- platform's owner, who answers it. As with an identity document (ق-289) the photo lives only
-- while the request waits. The badge is an approved row whose paper has not ended.
--
-- rollback: a table and an event kind the released code never reads.
SET lock_timeout = '5s';

CREATE TABLE brand_agencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL,
  -- the brand as it was named on the paper; a brand renamed since is not that brand
  brand_name text NOT NULL,
  paper_ends_on date NOT NULL,
  object_key text NULL UNIQUE,
  content_type text NULL,
  status text NOT NULL DEFAULT 'pending',
  decision_note text NULL,
  decided_at timestamptz(3) NULL,
  decided_by_owner_id uuid NULL REFERENCES platform_owners(id) ON DELETE RESTRICT,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT brand_agencies_brand_fk FOREIGN KEY (brand_id, store_id)
    REFERENCES store_brands (id, store_id) ON DELETE CASCADE,
  CONSTRAINT brand_agencies_name_size CHECK (char_length(brand_name) BETWEEN 1 AND 60),
  CONSTRAINT brand_agencies_status_known CHECK (
    status IN ('pending', 'approved', 'rejected', 'withdrawn')
  ),
  CONSTRAINT brand_agencies_note_size CHECK (char_length(decision_note) <= 500),
  -- waiting holds the paper; answered holds who and when, and a refusal its reason
  CONSTRAINT brand_agencies_shape CHECK (
    (status = 'pending' AND object_key IS NOT NULL AND content_type IS NOT NULL
       AND decided_at IS NULL AND decided_by_owner_id IS NULL)
    OR (status <> 'pending' AND object_key IS NULL AND content_type IS NULL
       AND decided_at IS NOT NULL AND decided_by_owner_id IS NOT NULL
       AND (status = 'approved' OR decision_note IS NOT NULL))
  )
);
-- one waiting request for a brand
CREATE UNIQUE INDEX brand_agencies_one_pending ON brand_agencies (brand_id)
  WHERE status = 'pending';
CREATE INDEX brand_agencies_queue_idx ON brand_agencies (status, created_at, id);
CREATE INDEX brand_agencies_brand_idx ON brand_agencies (brand_id, created_at DESC);
CREATE INDEX brand_agencies_store_idx ON brand_agencies (store_id);

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('brand.agency_answered', 'operational',
   'ق-538: جواب المنصة على ورقة وكالة علامة، ومعه السبب إن رُفضت أو سُحبت.', 100);
