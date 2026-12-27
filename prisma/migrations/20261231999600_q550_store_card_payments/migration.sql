-- ق-550 — an order of a merchant's own store paid by card: the payment has no market shopper behind
-- it, and the order and the merchant's switch name the method «card». The platform's switch for it
-- is written here, off.
--
-- rollback: the released code writes neither a payment without a shopper nor «card», and knows no
-- switch of this name; every row it wrote passes the new checks.
SET lock_timeout = '5s';

ALTER TABLE market_payments ALTER COLUMN shopper_id DROP NOT NULL;
ALTER TABLE market_payments ADD CONSTRAINT market_payments_shopper_present
  CHECK (shopper_id IS NOT NULL OR method = 'card') NOT VALID;
ALTER TABLE market_payments VALIDATE CONSTRAINT market_payments_shopper_present;

ALTER TABLE store_orders DROP CONSTRAINT store_orders_payment_method_allowed;
ALTER TABLE store_orders ADD CONSTRAINT store_orders_payment_method_allowed
  CHECK (payment_method_code IN ('legacy', 'cod', 'cash', 'zaincash', 'asiahawala', 'fib', 'card',
    'market_card', 'market_instalments', 'market_partner')) NOT VALID;
ALTER TABLE store_orders VALIDATE CONSTRAINT store_orders_payment_method_allowed;

ALTER TABLE payment_methods DROP CONSTRAINT payment_methods_code_known;
ALTER TABLE payment_methods ADD CONSTRAINT payment_methods_code_known
  CHECK (code IN ('cod', 'zaincash', 'asiahawala', 'fib', 'card')) NOT VALID;
ALTER TABLE payment_methods VALIDATE CONSTRAINT payment_methods_code_known;

INSERT INTO feature_flags (code, description, enabled_default)
VALUES ('store_card_payments', 'الدفع بالبطاقة في متجر التاجر', false)
ON CONFLICT (code) DO NOTHING;
