-- ق-570 — the server tells Meta of a store's orders: once when the order is placed, and again when
-- its customer has it.
--
-- store_marketing_settings
--   meta_key_sealed  the merchant's own key from Meta, sealed (auth/secret-box.ts)
--   meta_test_code   the code Meta's test page gives; what is told then shows there too
--   meta_told_at     when Meta last took what it was told; meta_refusal, why it last refused
-- meta_purchases     one row for an order whose customer agreed, and for no other order
--   browser          what his browser said with the order; NULL once nothing is left to tell
--   next_attempt_at  when to tell next. NULL: nothing is due
--
-- rollback: the released code names none of these.
SET lock_timeout = '5s';

ALTER TABLE store_marketing_settings
  ADD COLUMN meta_key_sealed text,
  ADD COLUMN meta_test_code text
    CONSTRAINT store_marketing_settings_meta_test_code CHECK (meta_test_code ~ '^[A-Za-z0-9]{3,40}$'),
  ADD COLUMN meta_told_at timestamptz(3),
  ADD COLUMN meta_refusal text
    CONSTRAINT store_marketing_settings_meta_refusal CHECK (meta_refusal IN ('key', 'pixel', 'other'));

CREATE TABLE meta_purchases (
  order_id        uuid PRIMARY KEY,
  store_id        uuid NOT NULL,
  browser         jsonb,
  attempts        integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz(3),
  told_at         timestamptz(3),
  received_at     timestamptz(3),
  receipt_told_at timestamptz(3),
  created_at      timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT meta_purchases_order_fk FOREIGN KEY (order_id, store_id)
    REFERENCES store_orders (id, store_id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT meta_purchases_due_has_browser CHECK (next_attempt_at IS NULL OR browser IS NOT NULL)
);
CREATE INDEX meta_purchases_store_id_idx ON meta_purchases (store_id);
CREATE INDEX meta_purchases_created_at_idx ON meta_purchases (created_at);
CREATE INDEX meta_purchases_due_idx ON meta_purchases (next_attempt_at)
  WHERE next_attempt_at IS NOT NULL;

-- Closed to every store until the platform's owner has seen a trial order arrive once in Meta's own
-- test page: he opens it for the store that tries it, then for all.
INSERT INTO capabilities (service_id, code, name, description, state, sort_order)
SELECT id, 'marketing.meta_purchases', 'المشتريات إلى Meta من كودك',
       'كودك يخبر Meta بالطلب وباستلامه، لمن وافق من الزبائن.', 'coming_soon', 16
FROM services WHERE code = 'marketing'
ON CONFLICT (code) DO NOTHING;
