-- Ideas study ع-2 — the orders list finds an order by its waybill (رقم البوليصة).
--
-- The number sits on the order (the first handover) and on each shipment (a re-send gets its own
-- number). The search asks both for an EXACT number inside one store, so each gets a
-- (store_id, tracking_number) index: without it every search reads every order of the store.
CREATE INDEX store_orders_store_tracking_idx ON store_orders (store_id, tracking_number);
CREATE INDEX shipments_store_tracking_idx ON shipments (store_id, tracking_number);
