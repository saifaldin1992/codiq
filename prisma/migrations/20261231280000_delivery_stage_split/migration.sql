-- Decision ق-320: «مؤجّل / تعذّر التسليم» becomes two stages. `postponed` keeps its code and now
-- reads «أجّل الزبون» (the customer asked to wait); `undeliverable` is new — «تعذّر التسليم», the
-- courier went and could not hand it over. Orders already at `postponed` stay there: which of the
-- two they meant was never recorded, and the merchant re-picks it when he next touches the order.
ALTER TABLE store_orders DROP CONSTRAINT store_orders_delivery_stage_known;
ALTER TABLE store_orders ADD CONSTRAINT store_orders_delivery_stage_known
  CHECK (delivery_stage IS NULL OR delivery_stage IN
    ('prepared', 'at_warehouse', 'with_courier', 'on_the_way', 'postponed', 'undeliverable',
     'returning'));

ALTER TABLE stores DROP CONSTRAINT stores_hidden_delivery_stages_known;
ALTER TABLE stores ADD CONSTRAINT stores_hidden_delivery_stages_known
  CHECK (hidden_delivery_stages <@ ARRAY['prepared', 'at_warehouse', 'with_courier', 'on_the_way',
                                         'postponed', 'undeliverable', 'returning']::TEXT[]);
