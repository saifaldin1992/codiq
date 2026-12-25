SET lock_timeout = '5s';

-- ق-511 (ق-437) — moved to a smaller plan: the day each feature it lacks stops, by switch code,
-- and the mail that says so. Null: nothing was open that the plan does not open.
-- rollback: a column the released code never reads, and one event kind.

ALTER TABLE merchant_subscriptions ADD COLUMN features_stopping JSONB;
ALTER TABLE merchant_subscriptions
  ADD CONSTRAINT merchant_subscriptions_features_stopping_object
  CHECK (features_stopping IS NULL OR jsonb_typeof(features_stopping) = 'object') NOT VALID;
ALTER TABLE merchant_subscriptions
  VALIDATE CONSTRAINT merchant_subscriptions_features_stopping_object;

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('subscription.features_stopping', 'operational',
   'ق-511: ميزات ليست في باقة التاجر الجديدة، واليوم الذي تتوقف فيه.', 100);
ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_store_scope;
ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_store_scope CHECK (
    store_id IS NOT NULL OR event_type IN (
      'auth.password_reset', 'trial.ending',
      'maintenance.scheduled', 'maintenance.ended', 'maintenance.cancelled',
      'shopper.email_confirm',
      'subscription.past_due', 'subscription.suspended', 'subscription.renewal_terms',
      'subscription.orders_near', 'subscription.orders_reached',
      'subscription.features_stopping',
      'account.email_change', 'account.security_notice',
      'account.registration_accepted', 'account.registration_refused',
      'identity.waiting', 'platform_message.received'
    )
  );
