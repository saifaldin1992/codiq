-- ق-322 (ت-7, second slice) — web push. One row is one browser that said yes: a market shopper
-- on the market app, or one store's customer on that store's app. The endpoint is the push
-- service's address for that browser, unique across the platform; p256dh and auth are the
-- browser's keys every message is encrypted to (RFC 8291). Marketing is a second, separate yes.
CREATE TABLE push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth_key TEXT NOT NULL,
  shopper_id UUID REFERENCES shoppers(id) ON DELETE CASCADE,
  customer_id UUID,
  store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
  marketing BOOLEAN NOT NULL DEFAULT false,
  failures SMALLINT NOT NULL DEFAULT 0,
  last_sent_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT push_subscriptions_endpoint_unique UNIQUE (endpoint),
  CONSTRAINT push_subscriptions_endpoint_https CHECK (endpoint LIKE 'https://%'),
  -- exactly one owner: a shopper, or a customer together with his store
  CONSTRAINT push_subscriptions_one_owner CHECK (
    (shopper_id IS NOT NULL AND customer_id IS NULL AND store_id IS NULL)
    OR (shopper_id IS NULL AND customer_id IS NOT NULL AND store_id IS NOT NULL)
  ),
  CONSTRAINT push_subscriptions_customer_fkey FOREIGN KEY (customer_id, store_id)
    REFERENCES customers(id, store_id) ON DELETE CASCADE
);

CREATE INDEX push_subscriptions_shopper_idx ON push_subscriptions (shopper_id)
  WHERE shopper_id IS NOT NULL;
CREATE INDEX push_subscriptions_customer_idx ON push_subscriptions (store_id, customer_id)
  WHERE customer_id IS NOT NULL;
