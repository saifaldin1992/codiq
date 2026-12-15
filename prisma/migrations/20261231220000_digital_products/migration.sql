-- Digital products (from the zad.gg review, approved 2026-12-15): a product with no shipment whose
-- buyer receives, once the order is paid, either one code per unit from a stock the merchant
-- uploads (gift cards, game codes, keys) or the same content for every buyer (a link, a text).
--
-- «Paid» is: a card payment confirmed, the order completed (cash collected), or the merchant
-- confirming he received the money. A code is never shown before.

ALTER TABLE products ADD COLUMN digital_kind TEXT;
ALTER TABLE products ADD COLUMN digital_content TEXT;
ALTER TABLE products ADD CONSTRAINT products_digital_kind
  CHECK (digital_kind IS NULL OR digital_kind IN ('codes', 'content'));
ALTER TABLE products ADD CONSTRAINT products_digital_content
  CHECK ((digital_kind = 'content') = (digital_content IS NOT NULL)
         AND (digital_content IS NULL OR char_length(digital_content) BETWEEN 1 AND 2000));

-- One row per code. The product's (single) variant carries the codes as its stock: uploading
-- adds stock, and the ordinary reservation at checkout is what stops two buyers taking the last
-- code. A code is taken only when it is handed over (`delivered`, with its order).
CREATE TABLE digital_codes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id     UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  product_id   UUID NOT NULL,
  code         TEXT NOT NULL CHECK (char_length(code) BETWEEN 1 AND 500),
  status       TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'delivered')),
  order_id     UUID REFERENCES store_orders(id) ON DELETE RESTRICT,
  delivered_at TIMESTAMPTZ(6),
  created_at   TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT digital_codes_product_fk FOREIGN KEY (product_id, store_id)
    REFERENCES products(id, store_id) ON DELETE CASCADE,
  CONSTRAINT digital_codes_order_when_taken CHECK ((status = 'available') = (order_id IS NULL)),
  CONSTRAINT digital_codes_unique UNIQUE (product_id, code)
);
CREATE INDEX digital_codes_product_status_idx ON digital_codes (product_id, status, created_at);
CREATE INDEX digital_codes_order_idx ON digital_codes (order_id);

-- What a buyer received, as it was handed over: the code, or the content as it read then (the
-- merchant may edit the product's content later; a buyer keeps what he was given).
CREATE TABLE digital_deliveries (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id      UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  order_id      UUID NOT NULL REFERENCES store_orders(id) ON DELETE CASCADE,
  order_item_id UUID NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  product_name  TEXT NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('code', 'content')),
  payload       TEXT NOT NULL,
  created_at    TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);
CREATE INDEX digital_deliveries_order_idx ON digital_deliveries (order_id, created_at);

-- A row of one store never names another store's order (review batch 11, fk:store).
CREATE TRIGGER digital_codes_order_store_match
  BEFORE INSERT OR UPDATE OF store_id, order_id ON digital_codes
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_orders', 'order_id');
CREATE TRIGGER digital_deliveries_order_store_match
  BEFORE INSERT OR UPDATE OF store_id, order_id ON digital_deliveries
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_orders', 'order_id');

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('order.digital_delivered', 'operational',
   'مشتريات رقميّة جاهزة في صفحة الطلب — الرسالة تحمل الرابط لا الرموز.', 110)
ON CONFLICT (event_type) DO NOTHING;
