-- ق-300 — no commission on a store's own orders; the market's orders pay the market's rate.
--
-- Until now one rate per plan (plan_versions.commission_bps) was charged on every completed
-- order, whether the shopper found the store himself or the market brought him. From here the
-- two are told apart on the order itself: `via_market` is stamped once, at the market's
-- checkout, and never changes. The ledger reads it when the order completes.

ALTER TABLE store_orders ADD COLUMN via_market BOOLEAN NOT NULL DEFAULT false;

-- Every market order was issued a hand-over code at its checkout (M6) and no other order ever
-- was, so the codes say which existing orders came through the market.
UPDATE store_orders o
   SET via_market = true
 WHERE EXISTS (SELECT 1 FROM order_handover_codes h WHERE h.order_id = o.id);

-- The market's rate, in basis points, owner-editable. 3% to start.
INSERT INTO platform_settings (key, value, updated_at)
VALUES ('market.commission_bps', '300', now())
ON CONFLICT (key) DO NOTHING;
