-- ق-566 — a merchant's phone hears about a new order: a browser that said yes may be a merchant's.
-- And the mail of a new order is always sent to him; the platform owner alone may stop it, store
-- by store. The merchant's own switch for that mail is taken out of his saved settings.
--
-- rollback: the released code names neither column, writes the two owners it knows (still allowed),
-- and reads a missing orderCreated as «on».
SET lock_timeout = '5s';

ALTER TABLE push_subscriptions
  ADD COLUMN merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
  DROP CONSTRAINT push_subscriptions_one_owner,
  -- exactly one owner: a shopper, a merchant, or a customer together with his store
  ADD CONSTRAINT push_subscriptions_one_owner CHECK (
    (shopper_id IS NOT NULL AND merchant_id IS NULL AND customer_id IS NULL AND store_id IS NULL)
    OR (merchant_id IS NOT NULL AND shopper_id IS NULL AND customer_id IS NULL AND store_id IS NULL)
    OR (customer_id IS NOT NULL AND store_id IS NOT NULL AND shopper_id IS NULL AND merchant_id IS NULL)
  );

CREATE INDEX push_subscriptions_merchant_idx ON push_subscriptions (merchant_id)
  WHERE merchant_id IS NOT NULL;

ALTER TABLE notification_settings
  ADD COLUMN order_mail_enabled BOOLEAN NOT NULL DEFAULT true;

UPDATE notification_settings
SET configuration = configuration #- '{preferences,orderCreated}'
WHERE configuration #> '{preferences,orderCreated}' IS NOT NULL;
