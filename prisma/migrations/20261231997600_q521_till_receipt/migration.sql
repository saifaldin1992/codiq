SET lock_timeout = '5s';
-- ق-521: the till's printed receipt. The device counts its own receipts, so the number is on the
-- paper before the sale reaches the server; the store's choices for the paper are one small object.
ALTER TABLE stores
  ADD COLUMN receipt_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD CONSTRAINT stores_receipt_settings_object CHECK (jsonb_typeof(receipt_settings) = 'object');

ALTER TABLE pos_tickets
  ADD COLUMN receipt_number integer,
  ADD CONSTRAINT pos_tickets_receipt_number_positive CHECK (receipt_number > 0);

CREATE INDEX pos_tickets_receipt_idx ON pos_tickets (store_id, device_id, receipt_number DESC);
