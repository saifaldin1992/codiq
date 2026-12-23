-- ق-432 — an order that is paid for and still owed codes says so on its own row, so the merchant's
-- «بحاجة لإجراء» finds it whatever its status is.
--
-- rollback: an unused column and index; the released code runs as before.
ALTER TABLE store_orders ADD COLUMN codes_owed BOOLEAN NOT NULL DEFAULT false;

-- «Paid for»: the payment says so, the order is completed, or its codes began to be handed over.
UPDATE store_orders o SET codes_owed = true
  FROM (SELECT i.order_id
          FROM order_items i
          JOIN products p ON p.id = i.product_id AND p.digital_kind = 'codes'
          LEFT JOIN LATERAL (SELECT count(*) AS handed FROM digital_deliveries d
                              WHERE d.order_item_id = i.id) d ON true
         GROUP BY i.order_id
        HAVING sum(i.quantity - d.handed) > 0) short
 WHERE o.id = short.order_id
   AND o.status NOT IN ('cancelled', 'rejected', 'returned')
   AND (o.payment_status = 'paid' OR o.status = 'completed'
        OR EXISTS (SELECT 1 FROM digital_deliveries d WHERE d.order_id = o.id AND d.kind = 'code'));

-- The stock of a codes product is its codes: the ones nobody has, and the ones handed to an order
-- that is still open.
WITH counted AS (
  SELECT v.id, v.store_id, v.product_id, v.stock_quantity AS was,
         (SELECT count(*) FROM digital_codes c
           WHERE c.product_id = p.id AND c.status = 'available')::int
         + COALESCE((SELECT sum(LEAST(r.quantity, (SELECT count(*) FROM digital_codes c
                                 WHERE c.product_id = p.id AND c.order_id = r.order_id)))
                       FROM inventory_reservations r
                      WHERE r.product_id = p.id AND r.status = 'active'), 0)::int AS stock
    FROM products p
    JOIN product_variants v ON v.product_id = p.id AND v.is_default
   WHERE p.digital_kind = 'codes'
), written AS (
  UPDATE product_variants v SET stock_quantity = c.stock
    FROM counted c WHERE v.id = c.id AND c.was <> c.stock
  RETURNING v.id
)
INSERT INTO inventory_movements (store_id, product_id, variant_id, delta, reason)
SELECT c.store_id, c.product_id, c.id, c.stock - c.was, 'digital_codes_only'
  FROM counted c JOIN written w ON w.id = c.id;

-- A handful of rows out of every order the store ever had.
CREATE INDEX store_orders_codes_owed_idx ON store_orders (store_id, created_at DESC, id DESC)
  WHERE codes_owed;

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('order.codes_owed', 'operational',
   'تنبيه التاجر: طلب مدفوع تنقصه رموز.', 110);
