-- ق-564 — nine verified stores are in the market: the platform's owner is told, and the market is
-- opened when the owner opens it. This adds the mail's kind; the moments themselves are rows of
-- platform_settings («market.ready_told_at», «market.opened_at»).
--
-- rollback: the released code sends no such mail. It opens the market by itself with nine stores.
SET lock_timeout = '5s';

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('platform.market_ready', 'operational',
   'ق-564: صار في السوق تسعة متاجر موثّقة، وفتحه ينتظر المالك.', 100);
ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_store_scope;
ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_store_scope CHECK (
    store_id IS NOT NULL OR event_type IN (
      'auth.password_reset', 'trial.ending',
      'maintenance.scheduled', 'maintenance.ended', 'maintenance.cancelled',
      'shopper.email_confirm',
      'subscription.past_due', 'subscription.suspended', 'subscription.renewal_terms',
      'subscription.orders_near', 'subscription.orders_reached',
      'subscription.sales_near', 'subscription.sales_last',
      'subscription.features_stopping', 'subscription.plan_fit', 'subscription.store_idle',
      'account.email_change', 'account.security_notice',
      'account.registration_accepted', 'account.registration_refused',
      'identity.waiting', 'platform_message.received', 'platform.natural_use_passed',
      'platform.market_ready'
    )
  );
