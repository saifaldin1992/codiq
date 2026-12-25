SET lock_timeout = '5s';

-- ق-510 — two mails to an applicant: his registration was accepted, or refused with its reason.
-- An account's, not a store's.
-- rollback: loosened, and two rows the released code never reads.

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('account.registration_accepted', 'operational', 'ق-510: قُبل تسجيل التاجر.', 100),
  ('account.registration_refused', 'operational', 'ق-510: رُفض تسجيل التاجر، ومعه السبب.', 100);
ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_store_scope;
ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_store_scope CHECK (
    store_id IS NOT NULL OR event_type IN (
      'auth.password_reset', 'trial.ending',
      'maintenance.scheduled', 'maintenance.ended', 'maintenance.cancelled',
      'shopper.email_confirm',
      'subscription.past_due', 'subscription.suspended', 'subscription.renewal_terms',
      'subscription.orders_near', 'subscription.orders_reached',
      'account.email_change', 'account.security_notice',
      'account.registration_accepted', 'account.registration_refused',
      'identity.waiting', 'platform_message.received'
    )
  );
