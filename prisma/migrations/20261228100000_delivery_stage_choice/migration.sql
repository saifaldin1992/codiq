-- Ideas study ع-1 (decision ق-287: a FIXED list the merchant chooses from).
--
-- The Iraqi order states the study asked for sit on the existing delivery stage, not on the order
-- status: the status drives the money (ledger, stock, loyalty, reports) and stays as it is.
-- «مؤجّل / تعذّر التسليم» is `postponed`, «راجع عند المندوب» is `returning`, «راجع كلّيّ» is the
-- `returned` status. The one missing is «تمّ التجهيز» — packed and waiting for the courier —
-- added here as `prepared`.
ALTER TABLE store_orders DROP CONSTRAINT store_orders_delivery_stage_known;
ALTER TABLE store_orders ADD CONSTRAINT store_orders_delivery_stage_known
  CHECK (delivery_stage IS NULL OR delivery_stage IN
    ('prepared', 'at_warehouse', 'with_courier', 'on_the_way', 'postponed', 'returning'));

-- The stages a store does NOT use. Hidden rather than chosen, so a stage added later shows until
-- the merchant hides it; an empty list (every store today) keeps every stage.
ALTER TABLE stores ADD COLUMN hidden_delivery_stages TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE stores ADD CONSTRAINT stores_hidden_delivery_stages_known
  CHECK (hidden_delivery_stages <@ ARRAY['prepared', 'at_warehouse', 'with_courier', 'on_the_way',
                                         'postponed', 'returning']::TEXT[]);
