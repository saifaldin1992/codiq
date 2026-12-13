-- Ideas study ج-8: how the store's invoice looks — a header and a footer line, a support phone,
-- and which optional parts it prints (issue date, SKU, product pictures, the customer's note,
-- a QR of the order number). One small object per store, read with every print run; the
-- application validates its keys, the database holds that it is an object.
ALTER TABLE stores
  ADD COLUMN invoice_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD CONSTRAINT stores_invoice_settings_object CHECK (jsonb_typeof(invoice_settings) = 'object');
