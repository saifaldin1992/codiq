-- Review batch 11: the money and state columns that had no CHECK.
--
--   - ledger_entries.subtotal_iqd / delivery_fee_iqd / commission_iqd: a ledger line holds
--     MAGNITUDES — its `entry_type` says which way the money moves (a return copies the
--     completion's amounts and subtracts them). A negative amount would be subtracted twice, and
--     the line can never be corrected: the table is append-only. Its two discount columns
--     already refuse a negative; these three did not.
--   - market_payments.fee_iqd: the lender's fee on an instalment plan, added to the price.
--   - store_orders.payment_status: free text; the code writes six values (checkout's
--     `initialPaymentStatus`, the card and refund paths) and the dashboard labels the same six.
--
-- NOT VALID: the checks bind every new write; an old row is not re-read, so a production row
-- that broke one cannot block the deploy (a ledger line could not be fixed anyway). The test
-- asks the data that no row breaks one.
--
-- Guarded by phase1-backend/tests/db-checks.integration.mjs.

ALTER TABLE ledger_entries
  ADD CONSTRAINT ledger_entries_amounts_nonnegative
  CHECK (subtotal_iqd >= 0 AND delivery_fee_iqd >= 0 AND commission_iqd >= 0) NOT VALID;

ALTER TABLE market_payments
  ADD CONSTRAINT market_payments_fee_nonnegative CHECK (fee_iqd >= 0) NOT VALID;

ALTER TABLE store_orders
  ADD CONSTRAINT store_orders_payment_status_known
  CHECK (payment_status IN ('unpaid', 'awaiting_transfer', 'awaiting_payment', 'instalments', 'paid',
                            'refunded')) NOT VALID;
