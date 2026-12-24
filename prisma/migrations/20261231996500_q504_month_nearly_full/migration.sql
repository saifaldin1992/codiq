SET lock_timeout = '5s';

-- ق-504 — two mails to a merchant about his plan's orders for the month: at 80%, and on reaching
-- the limit. Neither belongs to one store: the plan counts all of his together.
-- rollback: loosened, and two rows the released code never reads.

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('subscription.orders_near', 'operational', 'ق-504: طلبات الشهر بلغت ٨٠٪ من حد الباقة.', 100),
  ('subscription.orders_reached', 'operational', 'ق-504: طلبات الشهر بلغت حد الباقة.', 100);
ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_store_scope;
ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_store_scope CHECK (
    store_id IS NOT NULL OR event_type IN (
      'auth.password_reset', 'trial.ending',
      'maintenance.scheduled', 'maintenance.ended', 'maintenance.cancelled',
      'shopper.email_confirm',
      'subscription.past_due', 'subscription.suspended', 'subscription.renewal_terms',
      'subscription.orders_near', 'subscription.orders_reached',
      'account.email_change', 'account.security_notice', 'identity.waiting',
      'platform_message.received'
    )
  );
