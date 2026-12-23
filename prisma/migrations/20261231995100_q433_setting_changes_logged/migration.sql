-- ق-433 — a merchant's setting that changes is a line in each of his stores' activity logs, and a
-- line about a customer names him by his number alone: the screen reads the name he has now.
--
-- rollback: loosened. The released code writes neither new word, and still writes a name on a
-- customer's line; it reads the lines below as they are.
ALTER TABLE store_audit_events DROP CONSTRAINT store_audit_events_entity_type;
ALTER TABLE store_audit_events ADD CONSTRAINT store_audit_events_entity_type CHECK (entity_type IN
  ('product','product_category','coupon','staff_membership','product_variant',
   'store_verification','product_review','return_request','customer','merchant_setting'));
ALTER TABLE store_audit_events DROP CONSTRAINT store_audit_events_action;
ALTER TABLE store_audit_events ADD CONSTRAINT store_audit_events_action CHECK (action IN
  ('soft_deleted','restored','purged','purge_blocked',
   'verification.granted','verification.revoked',
   'review.hidden','review.unhidden',
   'return.approved','return.rejected',
   'customer.blocked','customer.unblocked','setting.changed'));

ALTER TABLE store_audit_events DISABLE TRIGGER store_audit_events_immutable;
UPDATE store_audit_events SET entity_label = 'زبون', entity_secondary = NULL
 WHERE entity_type = 'customer' AND entity_label <> 'زبون محذوف'
   AND (entity_label <> 'زبون' OR entity_secondary IS NOT NULL);
ALTER TABLE store_audit_events ENABLE TRIGGER store_audit_events_immutable;
