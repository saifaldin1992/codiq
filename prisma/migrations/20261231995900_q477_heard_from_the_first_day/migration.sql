-- ق-477 — a word from a store reaches the platform's owner by mail: at once, and at most once an
-- hour for one conversation; `platform_notified_at` is when he was last told of it.
--
-- rollback: loosened, plus a column the released code does not read.
SET lock_timeout = '5s';
ALTER TABLE platform_threads ADD COLUMN platform_notified_at timestamptz(6);

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('platform_message.received', 'operational', 'ق-477: رسالة من متجر إلى المنصة، تصل المالك.', 100);
ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_store_scope;
ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_store_scope CHECK (
    store_id IS NOT NULL OR event_type IN (
      'auth.password_reset', 'trial.ending',
      'maintenance.scheduled', 'maintenance.ended', 'maintenance.cancelled',
      'shopper.email_confirm',
      'subscription.past_due', 'subscription.suspended', 'subscription.renewal_terms',
      'account.email_change', 'account.security_notice', 'identity.waiting',
      'platform_message.received'
    )
  );
