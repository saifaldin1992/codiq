-- ق-275: the merchant hears about a late payment by email, not only from the dashboard banner.
--
-- Two account messages, written in the same statement that moves the subscription's state
-- (`advanceBillingStates`), so a state change and its email land together or not at all:
--   subscription.past_due  — the due date passed; the store still sells until the grace ends;
--   subscription.suspended — the grace is over; shoppers see maintenance until he pays.
-- They belong to the merchant's account, not to one of his stores: store_id is NULL, and the
-- store-less dedupe index (ق-185) keeps each one to a single email per due date.
INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('subscription.past_due', 'operational', 'ق-275: إشعار التاجر بأن دفعة اشتراكه حلّ موعدها — متجره يعمل حتى نهاية المهلة.', 150),
  ('subscription.suspended', 'operational', 'ق-275: إشعار التاجر بأن المهلة انتهت — متجره يظهر للزبائن في صيانة حتى الدفع.', 150)
ON CONFLICT (event_type) DO NOTHING;

ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_store_scope;
ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_store_scope CHECK (
    store_id IS NOT NULL OR event_type IN (
      'auth.password_reset', 'trial.ending',
      'maintenance.scheduled', 'maintenance.ended', 'maintenance.cancelled',
      'shopper.email_confirm',
      'subscription.past_due', 'subscription.suspended'
    )
  );
