-- ق-434 — a request to verify a store is answered in time: the owner is told it waits, and one
-- nobody answered is closed by itself, without a decider. The owner may also verify a store he
-- knows, with no document at all.
--
-- rollback: loosened, plus a column the released code does not read. The released code reads a
-- store verified without a document as verified, and shows no word for its kind.
ALTER TABLE store_identity_requests ADD COLUMN reminded_at timestamptz(3);
ALTER TABLE store_identity_requests DROP CONSTRAINT store_identity_requests_pending_shape;
ALTER TABLE store_identity_requests ADD CONSTRAINT store_identity_requests_pending_shape CHECK (
  (status = 'pending' AND object_key IS NOT NULL AND content_type IS NOT NULL
     AND decided_at IS NULL AND decided_by_owner_id IS NULL)
  OR (status <> 'pending' AND object_key IS NULL AND content_type IS NULL
     AND document_number IS NULL AND decided_at IS NOT NULL
     AND (decided_by_owner_id IS NOT NULL OR (status = 'rejected' AND decision_note IS NOT NULL)))
);
ALTER TABLE stores DROP CONSTRAINT stores_identity_document_kind_known;
ALTER TABLE stores ADD CONSTRAINT stores_identity_document_kind_known CHECK (
  identity_document_kind IS NULL
  OR identity_document_kind IN
    ('national_id', 'business_certificate', 'commercial_register', 'without_document')
);

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('identity.waiting', 'operational', 'ق-434: تذكير المالك بوثائق متاجر تنتظر قراره.', 100);
ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_store_scope;
ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_store_scope CHECK (
    store_id IS NOT NULL OR event_type IN (
      'auth.password_reset', 'trial.ending',
      'maintenance.scheduled', 'maintenance.ended', 'maintenance.cancelled',
      'shopper.email_confirm',
      'subscription.past_due', 'subscription.suspended', 'subscription.renewal_terms',
      'account.email_change', 'account.security_notice', 'identity.waiting'
    )
  );
