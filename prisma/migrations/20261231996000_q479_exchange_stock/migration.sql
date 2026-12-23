-- ق-479 (الشغلة 27) — an exchange's replacement settles its stock as any order does. The ones that
-- ended before the rule are brought to it here, by how each ended:
--
--   · cancelled or rejected: the pieces it held go back on sale;
--   · returned: they wait in «فحص المرتجعات»;
--   · completed: they leave the shelf, with a line in the stock trail. What can be sold does not
--     change: the pieces were held until now, and are taken now.
--
-- An open one keeps its pieces held. A second run finds nothing to settle.
--
-- rollback: rows only, in states the released code already reads.
SET lock_timeout = '5s';

UPDATE inventory_reservations r
   SET status = 'released', release_reason = o.status, released_at = now()
  FROM store_orders o
 WHERE o.id = r.order_id AND o.store_id = r.store_id AND o.source = 'exchange'
   AND o.status IN ('cancelled', 'rejected') AND r.status = 'active';

UPDATE inventory_reservations r
   SET return_disposition = 'pending_inspection', returned_at = now()
  FROM store_orders o
 WHERE o.id = r.order_id AND o.store_id = r.store_id AND o.source = 'exchange'
   AND o.status = 'returned' AND r.status = 'active' AND r.return_disposition = 'not_returned';

WITH settled AS (
  UPDATE inventory_reservations r
     SET status = 'consumed', consumed_at = now()
    FROM store_orders o
   WHERE o.id = r.order_id AND o.store_id = r.store_id AND o.source = 'exchange'
     AND o.status = 'completed' AND r.status = 'active'
  RETURNING r.store_id, r.product_id, r.variant_id, r.quantity
), taken AS (
  SELECT s.store_id, s.product_id, s.variant_id,
         LEAST(sum(s.quantity)::int, v.stock_quantity) AS quantity
    FROM settled s JOIN product_variants v ON v.id = s.variant_id
   GROUP BY s.store_id, s.product_id, s.variant_id, v.stock_quantity
), shelf AS (
  UPDATE product_variants v
     SET stock_quantity = v.stock_quantity - t.quantity
    FROM taken t
   WHERE v.id = t.variant_id AND t.quantity > 0
  RETURNING v.id
)
INSERT INTO inventory_movements (store_id, product_id, variant_id, delta, reason)
SELECT t.store_id, t.product_id, t.variant_id, -t.quantity, 'storefront_cod_completed'
  FROM taken t JOIN shelf ON shelf.id = t.variant_id;
