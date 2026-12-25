-- ق-505 (الشغلة 41) — the store's legal name and licence number, for the foot of its pages; and
-- «طلب حذف بيانات»: a shopper with no account asks by his order's number and his phone, and the
-- merchant answers. A request holds nobody's name or number: it points at the customer's row.
--
-- rollback: loosened. The released code names none of this; a line it cannot name in the activity
-- log is read as it is.
SET lock_timeout = '5s';

ALTER TABLE stores ADD COLUMN legal_name text, ADD COLUMN licence_number text;
ALTER TABLE stores ADD CONSTRAINT stores_legal_name_length
  CHECK (legal_name IS NULL OR char_length(legal_name) BETWEEN 1 AND 120);
ALTER TABLE stores ADD CONSTRAINT stores_licence_number_length
  CHECK (licence_number IS NULL OR char_length(licence_number) BETWEEN 1 AND 60);

CREATE TABLE customer_erasure_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL,
  outcome text,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  closed_at timestamptz(3),
  CONSTRAINT customer_erasure_requests_outcome CHECK (outcome IN ('erased', 'declined')),
  CONSTRAINT customer_erasure_requests_closed CHECK ((outcome IS NULL) = (closed_at IS NULL)),
  CONSTRAINT customer_erasure_requests_customer_store_fk FOREIGN KEY (customer_id, store_id)
    REFERENCES customers(id, store_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX customer_erasure_requests_one_open
  ON customer_erasure_requests(customer_id) WHERE closed_at IS NULL;
CREATE INDEX customer_erasure_requests_store_idx
  ON customer_erasure_requests(store_id, created_at);

ALTER TABLE store_audit_events DROP CONSTRAINT store_audit_events_action;
ALTER TABLE store_audit_events ADD CONSTRAINT store_audit_events_action CHECK (action IN
  ('soft_deleted','restored','purged','purge_blocked',
   'verification.granted','verification.revoked',
   'review.hidden','review.unhidden',
   'return.approved','return.rejected',
   'customer.blocked','customer.unblocked','customer.erased','setting.changed'));
