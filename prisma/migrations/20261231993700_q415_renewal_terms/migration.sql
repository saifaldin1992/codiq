-- ق-415 — a subscription payment names the published terms it was made on, and the day its period
-- begins. The price, the commission and the limits of a period are then one version's, and a
-- payment made early waits for its day.
--
-- Both are written together. A payment from before this has neither: its period runs on the version
-- the subscription was made with.
ALTER TABLE "subscription_payments"
  ADD COLUMN "plan_version_id" uuid,
  ADD COLUMN "period_from" timestamptz(3);
ALTER TABLE "subscription_payments"
  ADD CONSTRAINT "subscription_payments_plan_version_id_fkey" FOREIGN KEY ("plan_version_id")
    REFERENCES "plan_versions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscription_payments"
  ADD CONSTRAINT "subscription_payments_terms_pair"
    CHECK (("plan_version_id" IS NULL) = ("period_from" IS NULL)),
  ADD CONSTRAINT "subscription_payments_period"
    CHECK ("period_from" IS NULL OR "period_from" < "paid_through_after");
CREATE INDEX "subscription_payments_plan_version_idx" ON "subscription_payments" ("plan_version_id");

-- The mail that tells a merchant the price and the limits his next period begins with. An account
-- message, like the other two of the subscription (ق-275).
INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('subscription.renewal_terms', 'operational', 'ق-415: إشعار التاجر بسعر التجديد القادم وحدوده قبل موعده.', 150)
ON CONFLICT (event_type) DO NOTHING;
ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_store_scope;
ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_store_scope CHECK (
    store_id IS NOT NULL OR event_type IN (
      'auth.password_reset', 'trial.ending',
      'maintenance.scheduled', 'maintenance.ended', 'maintenance.cancelled',
      'shopper.email_confirm',
      'subscription.past_due', 'subscription.suspended', 'subscription.renewal_terms'
    )
  );
